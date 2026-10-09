/*
  TANGKAP LAYAR SITUS RESMI XINET & NEXSHOP
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "xinet atau nexshop harusnya pake capture web yg berhubungan lah dri
     xinet.id sama nexshop.cloud"

  Jadi berita yang membahas Xinet dan NexShop TIDAK memakai foto Wikimedia.
  Yang dipakai adalah TANGKAPAN LAYAR dari situs resmi perusahaan itu
  sendiri. Ini foto yang paling berhubungan: yang ditampilkan memang
  halaman asli produk yang sedang dibahas.

  Tangkapan diambil dari:
    - https://xinet.id       (situs perusahaan)
    - https://nexshop.cloud  (situs NexShop)

  Hasilnya disimpan ke nexshop-frontend/images/ supaya bisa disajikan
  dari server sendiri, bukan bergantung pada layanan luar.
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");
const path = require("path");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const KELUAR = path.join(__dirname, "..", "..", "nexshop-frontend", "images");

// Satu entri = satu tangkapan
const TANGKAPAN = [
    {
        nama: "xinet-situs-resmi.webp",
        url: "https://xinet.id",
        keterangan: "Halaman utama situs resmi Xinet",
        // Area yang diambil: bagian atas halaman (kepala + isi pembuka)
        lebar: 1280, tinggi: 720
    },
    {
        nama: "nexshop-situs-resmi.webp",
        url: "https://nexshop.cloud",
        keterangan: "Halaman utama situs resmi NexShop",
        lebar: 1280, tinggi: 720
    },
    {
        nama: "nexshop-portal-reseller.webp",
        url: "https://nexshop.cloud/portal-reseller",
        keterangan: "Halaman portal reseller NexShop",
        lebar: 1280, tinggi: 720
    }
];

(async () => {
    if (!fs.existsSync(KELUAR)) fs.mkdirSync(KELUAR, { recursive: true });

    const browser = await puppeteer.launch({
        executablePath: CHROME,
        headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars"]
    });

    console.log(`\n  ═══ TANGKAP LAYAR SITUS RESMI ═══\n`);

    for (const t of TANGKAPAN) {
        const page = await browser.newPage();
        await page.setViewport({ width: t.lebar, height: t.tinggi, deviceScaleFactor: 2 });

        try {
            await page.goto(t.url, { waitUntil: "networkidle2", timeout: 45000 });
            // Beri waktu font dan animasi masuk selesai
            await new Promise((r) => setTimeout(r, 2500));

            const tujuan = path.join(KELUAR, t.nama);
            await page.screenshot({ path: tujuan, type: "webp", quality: 88 });

            const ukuran = (fs.statSync(tujuan).size / 1024).toFixed(1);
            console.log(`  ✅ ${t.nama}`);
            console.log(`     ${t.keterangan}`);
            console.log(`     ${t.url}`);
            console.log(`     ${ukuran} KB\n`);
        } catch (e) {
            console.log(`  ❌ ${t.nama}  -- ${e.message.slice(0, 70)}\n`);
        }

        await page.close();
    }

    await browser.close();

    // Ringkas berkas yang dihasilkan
    console.log(`  ═══ BERKAS DI ${path.relative(process.cwd(), KELUAR)} ═══\n`);
    fs.readdirSync(KELUAR)
        .filter((f) => f.startsWith("xinet-") || f.startsWith("nexshop-situs") || f.startsWith("nexshop-portal"))
        .forEach((f) => {
            const s = (fs.statSync(path.join(KELUAR, f)).size / 1024).toFixed(1);
            console.log(`     ${f.padEnd(38)} ${s} KB`);
        });
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
