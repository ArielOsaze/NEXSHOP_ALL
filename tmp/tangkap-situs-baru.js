/*
  TANGKAP LAYAR SITUS RESMI UNTUK BERITA YANG BELUM PUNYA FOTO
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "masih banyak foto yg ga tampil dan thumbnail foto berita gada"
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"
    "jika pakai foto gunakan credit"

  KENAPA CARA INI:
    Pencarian foto Wikimedia untuk berita MPL memberi hasil MELENceng
    (bendera polisi, stasiun kereta, botol minuman). Karena itu untuk
    berita tentang perusahaan/produk tertentu, yang paling TEPAT adalah
    TANGKAPAN LAYAR SITUS RESMI-nya sendiri.

  YANG DIAMBIL (satu halaman berbeda per berita, supaya tidak kembar):

    Berita MPL / Mobile Legends:
      mpl.id                  -> portal resmi MPL Indonesia
      mobilelegends.com       -> situs resmi game
      m.mobilelegends.com/en  -> versi mobile
      moonton.com             -> perusahaan pembuat

    Berita teknologi lain:
      apple.com/iphone        -> iPhone 18 Pro
      whatsapp.com            -> WhatsApp
      bssn.go.id              -> BSSN
      komdigi.go.id           -> Komdigi
      samsung.com             -> Samsung lipat
      kementan.go.id          -> Kementerian Pertanian (cabai)
      manutd.com              -> Manchester United (coaching clinic)

  Hasil disimpan ke nexshop-frontend/images/ dengan nama yang jelas.
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");
const path = require("path");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const FOLDER = path.join(process.cwd(), "nexshop-frontend", "images");

/** [nama berkas, url, keterangan] */
const TARGET = [
    ["mpl-id.webp", "https://mpl.id/", "Portal resmi MPL Indonesia (mpl.id)"],
    ["mobile-legends.webp", "https://www.mobilelegends.com/", "Situs resmi Mobile Legends: Bang Bang"],
    ["mobile-legends-mobile.webp", "https://m.mobilelegends.com/en", "Situs resmi Mobile Legends (versi mobile)"],
    ["moonton.webp", "https://www.moonton.com/", "Situs resmi Moonton (pembuat Mobile Legends)"],
    ["apple-iphone.webp", "https://www.apple.com/iphone/", "Halaman resmi iPhone (apple.com)"],
    ["whatsapp.webp", "https://www.whatsapp.com/", "Situs resmi WhatsApp"],
    ["bssn.webp", "https://www.bssn.go.id/", "Situs resmi Badan Siber dan Sandi Negara"],
    ["komdigi.webp", "https://www.komdigi.go.id/", "Situs resmi Kementerian Komunikasi dan Digital"],
    ["samsung.webp", "https://www.samsung.com/id/", "Situs resmi Samsung Indonesia"],
    ["kementan.webp", "https://www.pertanian.go.id/", "Situs resmi Kementerian Pertanian"],
    ["manutd.webp", "https://www.manutd.com/", "Situs resmi Manchester United"]
];

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars", "--window-size=1440,900"]
    });

    console.log(`\n  ═══ TANGKAP LAYAR SITUS RESMI ═══\n`);

    const berhasil = [];

    for (const [nama, url, ket] of TARGET) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 900 });

        try {
            await page.goto(url, { waitUntil: "networkidle2", timeout: 45000 });
            await new Promise((r) => setTimeout(r, 3000));

            // Tutup dialog cookie kalau ada
            await page.evaluate(() => {
                const teks = ["accept", "terima", "setuju", "agree", "allow", "ok", "got it", "mengerti"];
                document.querySelectorAll("button, a[role='button'], [class*='cookie'] button").forEach((el) => {
                    const t = (el.textContent || "").trim().toLowerCase();
                    if (teks.some((x) => t === x || t.includes(x)) && t.length < 30) {
                        try { el.click(); } catch (e) {}
                    }
                });
            });
            await new Promise((r) => setTimeout(r, 1500));

            const jalur = path.join(FOLDER, nama);
            await page.screenshot({ path: jalur, clip: { x: 0, y: 0, width: 1440, height: 810 } });

            const ukuran = fs.statSync(jalur).size;
            if (ukuran < 5000) {
                console.log(`  ⚠️  ${nama.padEnd(28)} terlalu kecil (${ukuran} byte) -- mungkin kosong`);
                fs.unlinkSync(jalur);
            } else {
                berhasil.push({ nama, ket });
                console.log(`  ✅ ${nama.padEnd(28)} ${(ukuran / 1024).toFixed(0)} KB  ${ket}`);
            }
        } catch (e) {
            console.log(`  ❌ ${nama.padEnd(28)} ${e.message.slice(0, 50)}`);
        }

        await page.close();
    }

    await browser.close();

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     tangkapan berhasil: ${berhasil.length}/${TARGET.length}\n`);

    fs.writeFileSync(path.join(process.cwd(), "tmp", "tangkapan-baru.json"), JSON.stringify(berhasil, null, 2), "utf8");
})().catch((e) => console.log("  ❌ " + e.message));
