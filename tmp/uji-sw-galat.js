/*
  TANGKAP GALAT DI DALAM SERVICE WORKER SAAT PUSH MASUK
  ═══════════════════════════════════════════════════════════════════════

  KENAPA
    Chrome headless tidak menyimpan/menampilkan notifikasi, jadi
    getNotifications() selalu kosong di sana (terbukti: showNotification
    langsung pun hasilnya 0). Yang BISA diperiksa: apakah handler push di
    service worker BERJALAN TANPA GALAT saat pesan masuk.

  CARA KERJA
    Pasang pendengar pada target service worker (Runtime.exceptionThrown +
    console), kirim pesan push tiruan lewat CDP, lalu laporkan galat apa pun
    yang muncul dari dalam service worker.

  PEMAKAIAN
    node tmp/uji-sw-galat.js
*/

const puppeteer = require("puppeteer-core");

(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new",
        userDataDir: "tmp/profil-uji-push",
        args: ["--no-sandbox", "--enable-features=PushMessaging"]
    });
    const konteks = b.defaultBrowserContext();
    await konteks.overridePermissions("https://nexshop.cloud", ["notifications"]);

    const galatSW = [];
    const logSW = [];

    // Tangkap target service worker
    b.on("targetcreated", async (target) => {
        if (target.type() !== "service_worker") return;
        try {
            const sesi = await target.createCDPSession();
            await sesi.send("Runtime.enable");
            sesi.on("Runtime.exceptionThrown", (ev) => {
                galatSW.push(ev.exceptionDetails?.exception?.description || ev.exceptionDetails?.text || "galat tak dikenal");
            });
            sesi.on("Runtime.consoleAPICalled", (ev) => {
                logSW.push((ev.args || []).map((a) => a.value || a.description || "").join(" "));
            });
        } catch (_) {}
    });

    const p = await b.newPage();
    await p.goto("https://nexshop.cloud/berita", { waitUntil: "domcontentloaded", timeout: 60000 });
    await new Promise((r) => setTimeout(r, 4000));

    const cdp = await p.target().createCDPSession();
    await cdp.send("ServiceWorker.enable");
    const regs = [];
    cdp.on("ServiceWorker.workerRegistrationUpdated", (ev) => {
        (ev.registrations || []).forEach((r) => { if (r.scopeURL && r.scopeURL.indexOf("nexshop") !== -1) regs.push(r); });
    });
    await new Promise((r) => setTimeout(r, 2500));
    if (!regs.length) { console.log("  ❌ registrasi SW tidak terbaca"); await b.close(); return; }

    // Kirim 3 pesan push berturut-turut (termasuk bentuk yang rusak,
    // untuk memastikan service worker tidak error saat data aneh)
    const uji = [
        { nama: "pesan normal", data: JSON.stringify({ title: "Berita baru: uji", body: "Isi uji", url: "/berita", icon: "/images/nexshop-logo-192.png", tag: "nexshop-news" }) },
        { nama: "tanpa judul", data: JSON.stringify({ body: "Hanya isi" }) },
        { nama: "bukan JSON", data: "teks biasa" }
    ];

    for (const t of uji) {
        console.log(`  mengirim ${t.nama}…`);
        try {
            await cdp.send("ServiceWorker.deliverPushMessage", {
                origin: "https://nexshop.cloud",
                registrationId: regs[regs.length - 1].registrationId,
                data: t.data
            });
        } catch (e) {
            console.log("     CDP gagal: " + e.message);
        }
        await new Promise((r) => setTimeout(r, 1500));
    }

    console.log("");
    if (galatSW.length) {
        console.log("  ❌ ADA GALAT di service worker:");
        galatSW.slice(0, 5).forEach((g) => console.log("     " + String(g).slice(0, 200)));
    } else {
        console.log("  ✅ service worker memproses semua pesan push TANPA galat");
    }
    if (logSW.length) {
        console.log("  catatan console SW: " + logSW.slice(0, 5).join(" | ").slice(0, 200));
    }

    await b.close();
})();
