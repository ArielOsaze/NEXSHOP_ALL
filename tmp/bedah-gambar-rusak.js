/*
  UKUR GAMBAR RUSAK DI BROWSER -- DENGAN KODE STATUS
  ═══════════════════════════════════════════════════════════════════════

  KENAPA SKRIP INI ADA:

  Dua pengukuran memberi hasil BERBEDA:
    - Diuji dari Node.js di server : 164/164 URL gambar balas HTTP 200
    - Diukur di browser            : 4 dari 21 gambar RUSAK

  Kalau dua pengukuran berbeda, yang benar adalah yang SESUAI KEADAAN
  PEMBACA -- yaitu browser. Jadi yang perlu dicari tahu: APA yang berbeda
  antara permintaan server dan permintaan browser?

  Bedanya antara lain:
    - browser mengirim header Referer
    - browser meminta BANYAK gambar sekaligus (21 permintaan beruntun)
    - browser memakai cache

  Skrip ini menangkap setiap permintaan gambar beserta KODE STATUS-nya,
  URL LENGKAPNYA (tidak dipotong), dan alasan kegagalannya. Jadi
  penyebabnya bisa dipastikan, bukan ditebak.
*/

const puppeteer = require("puppeteer-core");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-dev-shm-usage"]
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    const gambarGagal = [];
    const gambarOke = [];

    page.on("response", (res) => {
        const u = res.url();
        if (!/\.(jpg|jpeg|png|gif|webp|svg)(\?|$)/i.test(u) && !/wikimedia/.test(u)) return;
        if (res.status() >= 400) {
            gambarGagal.push({ url: u, status: res.status() });
        } else {
            gambarOke.push({ url: u, status: res.status() });
        }
    });
    page.on("requestfailed", (req) => {
        const u = req.url();
        if (!/wikimedia|\.(jpg|jpeg|png|webp)/i.test(u)) return;
        gambarGagal.push({ url: u, status: 0, alasan: (req.failure() || {}).errorText || "?" });
    });

    await page.goto("https://nexshop.cloud/berita", { waitUntil: "networkidle2", timeout: 60000 });
    await new Promise((r) => setTimeout(r, 8000));

    console.log(`\n  ═══ PERMINTAAN GAMBAR ═══`);
    console.log(`    berhasil : ${gambarOke.length}`);
    console.log(`    GAGAL    : ${gambarGagal.length}`);

    if (gambarGagal.length) {
        console.log(`\n  ═══ GAMBAR YANG GAGAL (URL LENGKAP) ═══`);
        gambarGagal.forEach((g, i) => {
            console.log(`\n    ${i + 1}. status ${g.status}${g.alasan ? " (" + g.alasan + ")" : ""}`);
            console.log(`       ${g.url}`);
        });
    }

    // Bandingkan dengan yang ada di database: URL-nya sama atau beda?
    console.log(`\n  ═══ APAKAH URL DI HALAMAN = URL DI DATABASE? ═══`);
    const diHalaman = await page.evaluate(() =>
        Array.from(document.querySelectorAll("img")).map((g) => ({ src: g.src, oke: g.complete && g.naturalWidth > 0 }))
    );
    const rusakDiHalaman = diHalaman.filter((g) => !g.oke);
    console.log(`    gambar di halaman: ${diHalaman.length}, rusak: ${rusakDiHalaman.length}`);
    rusakDiHalaman.forEach((g) => console.log(`      ❌ ${g.src}`));

    // Uji ulang satu URL yang gagal, langsung dari dalam browser
    if (rusakDiHalaman.length) {
        console.log(`\n  ═══ UJI ULANG DI DALAM BROWSER ═══`);
        const hasil = await page.evaluate(async (daftar) => {
            const keluar = [];
            for (const u of daftar.slice(0, 4)) {
                try {
                    const r = await fetch(u, { method: "GET", mode: "no-cors" });
                    keluar.push({ url: u.slice(0, 80), tipe: r.type, status: r.status });
                } catch (e) {
                    keluar.push({ url: u.slice(0, 80), error: String(e.message).slice(0, 60) });
                }
            }
            return keluar;
        }, rusakDiHalaman.map((g) => g.src));
        hasil.forEach((h) => console.log(`      ${JSON.stringify(h).slice(0, 150)}`));
    }

    // Cek header Referer: apakah Wikimedia menolak karena referer?
    console.log(`\n  ═══ UJI DENGAN & TANPA REFERER ═══`);
    const ujiRef = await page.evaluate(async (u) => {
        const keluar = {};
        try {
            const r1 = await fetch(u, { headers: { "Referer": "https://nexshop.cloud/berita" }, mode: "no-cors" });
            keluar.denganReferer = "status " + r1.status + " tipe " + r1.type;
        } catch (e) { keluar.denganReferer = "error: " + e.message.slice(0, 50); }
        try {
            const r2 = await fetch(u, { mode: "no-cors" });
            keluar.tanpaReferer = "status " + r2.status + " tipe " + r2.type;
        } catch (e) { keluar.tanpaReferer = "error: " + e.message.slice(0, 50); }
        return keluar;
    }, rusakDiHalaman[0].src);
    console.log(`      ${JSON.stringify(ujiRef)}`);

    // Ambil daftar gambar berhasil untuk membandingkan polanya
    console.log(`\n  ═══ POLA URL YANG BERHASIL vs GAGAL ═══`);
    const host = (u) => { try { return new URL(u).host; } catch (e) { return "?"; } };
    const golongan = {};
    gambarOke.forEach((g) => { const h = host(g.url); golongan[h] = (golongan[h] || 0) + 1; });
    console.log("    berhasil:");
    Object.entries(golongan).forEach(([h, n]) => console.log(`      ${String(n).padStart(3)}  ${h}`));
    console.log("    gagal:");
    gambarGagal.forEach((g) => console.log(`      ${g.status}  ${host(g.url)}  ${g.url.slice(-50)}`));

    await browser.close();
})().catch((e) => console.log("  ❌ " + e.message));
