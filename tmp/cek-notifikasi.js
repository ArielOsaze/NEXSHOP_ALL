/*
  PERIKSA APAKAH NOTIFIKASI SUDAH SAMPAI KE PERAMBAN
  ═══════════════════════════════════════════════════════════════════════

  Memakai profil peramban yang SAMA dengan uji sebelumnya
  (tmp/profil-uji-push). Langganan push tersimpan di profil itu, jadi
  begitu peramban tersambung lagi:
    - notifikasi yang tertunda (kalau ada) langsung diantar, ATAU
    - notifikasi yang sudah tampil masih bisa dibaca lewat getNotifications()

  PEMAKAIAN
    node tmp/cek-notifikasi.js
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
    await new Promise((r) => setTimeout(r, 5000));

    // Status langganan masih ada?
    const status = await p.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration();
        if (!reg) return { sw: false };
        const sub = await reg.pushManager.getSubscription();
        return { sw: true, langganan: !!sub, endpoint: sub ? sub.endpoint.slice(0, 50) + "…" : null };
    });
    console.log("  service worker : " + (status.sw ? "✅ terdaftar" : "❌ tidak ada"));
    console.log("  langganan push : " + (status.langganan ? "✅ " + status.endpoint : "❌ tidak ada"));

    // Notifikasi yang tampil / tertunda
    console.log("\n  menunggu notifikasi diantar (maks 3 menit)…");
    let notif = null;
    for (let i = 0; i < 36; i++) {
        notif = await p.evaluate(async () => {
            const reg = await navigator.serviceWorker.getRegistration();
            if (!reg) return null;
            const daftar = await reg.getNotifications();
            if (!daftar.length) return null;
            return { judul: daftar[0].title, isi: daftar[0].body, url: (daftar[0].data || {}).url };
        });
        if (notif) break;
        await new Promise((r) => setTimeout(r, 5000));
        if (i % 6 === 5) console.log(`     … ${(i + 1) * 5} detik`);
    }

    if (notif) {
        console.log("\n  ✅ NOTIFIKASI DITERIMA PERAMBAN");
        console.log("     judul : " + notif.judul);
        console.log("     isi   : " + notif.isi);
        console.log("     klik ke: " + notif.url);
    } else {
        console.log("\n  ❌ belum ada notifikasi diterima");
    }

    await b.close();
})();
