/*
  UJI HANDLER PUSH DI SERVICE WORKER (lewat Chrome DevTools Protocol)
  ═══════════════════════════════════════════════════════════════════════

  KENAPA
    Chrome mode headless TIDAK menampilkan notifikasi sistem, jadi rantai
    "server -> FCM -> notifikasi tampil" tidak bisa diverifikasi utuh di
    headless. Yang BISA diverifikasi di sini: service worker menerima pesan
    push dan MENAMPILKAN notifikasi dengan benar (judul, isi, tautan).
    Caranya: CDP ServiceWorker.deliverPushMessage mengirim pesan push
    tiruan persis seperti yang dikirim server.

  PEMAKAIAN
    node tmp/uji-sw-push.js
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

    const p = await b.newPage();
    await p.goto("https://nexshop.cloud/berita", { waitUntil: "domcontentloaded", timeout: 60000 });
    await new Promise((r) => setTimeout(r, 4000));

    // Aktifkan pemantauan service worker lewat CDP
    const cdp = await p.target().createCDPSession();
    await cdp.send("ServiceWorker.enable");

    const regs = [];
    cdp.on("ServiceWorker.workerRegistrationUpdated", (ev) => {
        (ev.registrations || []).forEach((r) => {
            if (r.scopeURL && r.scopeURL.indexOf("nexshop.cloud") !== -1) regs.push(r);
        });
    });
    await new Promise((r) => setTimeout(r, 2500));

    // Pastikan service worker aktif
    const adaSW = await p.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration();
        return !!reg;
    });
    console.log("  service worker terdaftar : " + (adaSW ? "✅" : "❌"));
    console.log("  registrasi terbaca CDP   : " + regs.length);

    if (!adaSW || !regs.length) { console.log("  ❌ tidak bisa lanjut"); await b.close(); return; }

    const regId = regs[regs.length - 1].registrationId;
    const muatan = JSON.stringify({
        title: "Uji notifikasi NexShop News",
        body: "Kalau baris ini terbaca, notifikasi berita siap dipakai.",
        url: "/berita",
        icon: "/images/nexshop-logo-192.png",
        tag: "nexshop-news"
    });

    // Kirim pesan push tiruan ke service worker
    console.log("  mengirim pesan push tiruan lewat CDP…");
    try {
        await cdp.send("ServiceWorker.deliverPushMessage", {
            origin: "https://nexshop.cloud",
            registrationId: regId,
            data: muatan
        });
    } catch (e) {
        console.log("  ❌ deliverPushMessage gagal: " + e.message);
        await b.close();
        return;
    }

    // Periksa notifikasi yang tampil
    let notif = null;
    for (let i = 0; i < 10; i++) {
        await new Promise((r) => setTimeout(r, 800));
        notif = await p.evaluate(async () => {
            const reg = await navigator.serviceWorker.getRegistration();
            if (!reg) return null;
            const daftar = await reg.getNotifications();
            if (!daftar.length) return null;
            return { judul: daftar[0].title, isi: daftar[0].body, url: (daftar[0].data || {}).url };
        });
        if (notif) break;
    }

    if (notif) {
        console.log("\n  ✅ SERVICE WORKER MENAMPILKAN NOTIFIKASI");
        console.log("     judul   : " + notif.judul);
        console.log("     isi     : " + notif.isi);
        console.log("     klik ke : " + notif.url);
    } else {
        console.log("\n  ❌ notifikasi tidak terbentuk dari pesan push");
    }

    await b.close();
})();
