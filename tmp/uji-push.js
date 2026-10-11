/*
  UJI WEB PUSH NEXSHOP NEWS — dari ujung ke ujung
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "notif berita dr atas gitu langsung dr web apa bisa"
    "jd notif di hp masuk dr web"

  YANG DIUJI (rantai lengkap, bukan potongan)
    1. Halaman portal menampilkan tombol "Aktifkan notifikasi"
    2. Menekan tombol -> izin -> service worker terdaftar -> langganan push
    3. Langganan tersimpan di server
    4. Server mengirim notifikasi (dipicu dari luar skrip ini)
    5. Peramban BENAR-BENAR menerima dan menampilkannya
       (dicek lewat registration.getNotifications())

  CARA PAKAI
    node tmp/uji-push.js tunggu     -> berlangganan lalu MENUNGGU notifikasi
                                       (tulis hasil ke tmp/uji-push-hasil.json)
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");

const MODE = process.argv[2] || "tunggu";
const BERKAS_HASIL = "tmp/uji-push-hasil.json";
const PROFIL = "tmp/profil-uji-push";

function tulis(isi) {
    fs.writeFileSync(BERKAS_HASIL, JSON.stringify(isi, null, 2));
    console.log(JSON.stringify(isi, null, 2));
}

(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new",
        userDataDir: PROFIL,
        args: ["--no-sandbox", "--disable-http-cache", "--enable-features=PushMessaging"]
    });

    // Izinkan notifikasi tanpa dialog (uji otomatis tidak bisa menekan dialog)
    const konteks = b.defaultBrowserContext();
    await konteks.overridePermissions("https://nexshop.cloud", ["notifications"]);

    const p = await b.newPage();
    await p.setViewport({ width: 1280, height: 1000 });
    await p.setCacheEnabled(false);

    console.log("  membuka portal berita…");
    await p.goto("https://nexshop.cloud/berita", { waitUntil: "networkidle2", timeout: 60000 });
    await new Promise((r) => setTimeout(r, 4000));

    // Tutup spanduk cookie supaya tidak menghalangi
    await p.evaluate(() => {
        const btn = [...document.querySelectorAll(".nexshop-cookie-button")].find((b) => /terima/i.test(b.textContent));
        if (btn) btn.click();
    });
    await new Promise((r) => setTimeout(r, 800));

    // Gulir ke bagian langganan
    await p.evaluate(() => {
        const el = document.getElementById("nwsPushBtn");
        if (el) el.scrollIntoView({ block: "center" });
    });
    await new Promise((r) => setTimeout(r, 800));

    // 1. Tombol ada?
    const adaTombol = await p.evaluate(() => !!document.getElementById("nwsPushBtn"));
    console.log(`  tombol "Aktifkan notifikasi": ${adaTombol ? "✅ ada" : "❌ TIDAK ADA"}`);
    if (!adaTombol) { tulis({ sukses: false, alasan: "tombol tidak ada" }); await b.close(); return; }

    // 2. Klik tombol
    console.log("  menekan tombol…");
    await p.click("#nwsPushBtn");

    // Tunggu proses selesai (izin -> SW -> langganan -> kirim ke server)
    let langganan = null;
    for (let i = 0; i < 25; i++) {
        await new Promise((r) => setTimeout(r, 1000));
        langganan = await p.evaluate(async () => {
            if (!("serviceWorker" in navigator)) return null;
            const reg = await navigator.serviceWorker.getRegistration();
            if (!reg) return null;
            const sub = await reg.pushManager.getSubscription();
            return sub ? { endpoint: sub.endpoint.slice(0, 60) + "…" } : null;
        });
        if (langganan) break;
    }

    const status = await p.evaluate(() => {
        const el = document.getElementById("nwsPushStatus");
        const btn = document.getElementById("nwsPushBtn");
        return { teks: el ? el.textContent : "", aksi: btn ? btn.getAttribute("data-aksi") : "" };
    });

    console.log(`  langganan push : ${langganan ? "✅ dibuat (" + langganan.endpoint + ")" : "❌ tidak terbentuk"}`);
    console.log(`  status di layar: "${status.teks}" (aksi tombol: ${status.aksi})`);

    if (!langganan) {
        tulis({ sukses: false, alasan: "langganan push tidak terbentuk", status });
        await b.close();
        return;
    }

    if (MODE !== "tunggu") { tulis({ sukses: true, langganan }); await b.close(); return; }

    // 3. Menunggu notifikasi benar-benar diterima peramban
    console.log("\n  ⏳ menunggu notifikasi dari server (maks 8 menit)…");
    let notifikasi = null;
    for (let i = 0; i < 96; i++) {
        await new Promise((r) => setTimeout(r, 5000));
        notifikasi = await p.evaluate(async () => {
            const reg = await navigator.serviceWorker.getRegistration();
            if (!reg) return null;
            const daftar = await reg.getNotifications();
            if (!daftar.length) return null;
            return { judul: daftar[0].title, isi: daftar[0].body, url: (daftar[0].data || {}).url };
        });
        if (notifikasi) break;
        if (i % 6 === 5) console.log(`     … sudah menunggu ${(i + 1) * 5} detik`);
    }

    if (notifikasi) {
        console.log(`\n  ✅ NOTIFIKASI DITERIMA PERAMBAN`);
        console.log(`     judul: ${notifikasi.judul}`);
        console.log(`     isi  : ${notifikasi.isi}`);
        console.log(`     buka : ${notifikasi.url}`);
        tulis({ sukses: true, langganan, notifikasi });
    } else {
        console.log("\n  ❌ notifikasi tidak diterima dalam batas waktu");
        tulis({ sukses: false, alasan: "notifikasi tidak diterima", langganan });
    }
    await b.close();
})();
