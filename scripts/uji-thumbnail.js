/*
  UJI THUMBNAIL PORTAL DI BROWSER NYATA
  ═══════════════════════════════════════════════════════════════════════

  Kenapa: kolom `image_url` terisi BUKAN bukti gambar tampil. Yang terbukti
  hanya `img.complete && img.naturalWidth > 0` setelah halaman digulir
  sampai bawah (gambar `loading="lazy"` di bawah lipatan wajar 0 sebelum
  masuk layar).

  Jalankan:  node scripts/uji-thumbnail.js
  Keluaran : tmp/thumb-laporan.json + tmp/berita-produksi.png
*/

const fs = require("fs");
const path = require("path");
const puppeteer = require("puppeteer-core");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const URL_UJI = "https://nexshop.cloud/berita";
const KELUAR = path.resolve(__dirname, "..", "tmp");

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME,
        headless: "new",
        args: ["--no-sandbox", "--disable-dev-shm-usage", "--window-size=1440,1100"]
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 1100, deviceScaleFactor: 1 });
    await page.goto(URL_UJI, { waitUntil: "networkidle2", timeout: 90000 });
    // Tunggu kartu benar-benar dirender JavaScript, jangan hanya network idle.
    await page.waitForSelector(".article-card", { timeout: 40000 }).catch(() => {});
    await new Promise((r) => setTimeout(r, 2500));

    // gulir sampai bawah supaya lazy-load terpicu
    await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 600) {
            window.scrollTo(0, y);
            await new Promise((r) => setTimeout(r, 120));
        }
        window.scrollTo(0, 0);
    });
    await new Promise((r) => setTimeout(r, 2500));

    const hasil = await page.evaluate(() => {
        const imgs = [...document.querySelectorAll("img")];
        const artikel = imgs.filter((i) => /\/images\//.test(i.currentSrc || i.src));
        return {
            totalImg: imgs.length,
            totalArtikel: artikel.length,
            ok: artikel.filter((i) => i.complete && i.naturalWidth > 0).length,
            rusak: artikel
                .filter((i) => !(i.complete && i.naturalWidth > 0))
                .map((i) => ({ src: (i.currentSrc || i.src).slice(-70), alt: (i.alt || "").slice(0, 40) })),
            kartu: document.querySelectorAll(".article-card").length,
            kartuTanpaGambar: [...document.querySelectorAll(".article-card")].filter((c) => !c.querySelector("img")).length,
            judulHalaman: document.title
        };
    });

    fs.writeFileSync(path.join(KELUAR, "thumb-laporan.json"), JSON.stringify(hasil, null, 1));
    await page.screenshot({ path: path.join(KELUAR, "berita-produksi.png"), fullPage: false });
    console.log(JSON.stringify(hasil, null, 1));
    await browser.close();
})().catch((e) => { console.log("GAGAL:", e.message); process.exit(1); });
