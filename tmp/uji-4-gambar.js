/*
  UJI LANGSUNG DI BROWSER: KENAPA 4 GAMBAR GAGAL?
  ═══════════════════════════════════════════════════════════════════════

  FAKTA YANG SUDAH DIKETAHUI:
    - curl dari mesin lokal: URL dengan & tanpa parameter -> HTTP 200,
      ukuran 1.584.239 byte (1,5 MB)
    - Di browser: 4 gambar gagal, 6 gambar berhasil, dari host yang SAMA
    - Gambar yang BERHASIL : 167 KB
    - Gambar yang GAGAL    : 1,5 MB
    - URL yang gagal punya ?utm_source=...&utm_campaign=...&utm_content=...

  KECURIGAAN YANG DIUJI DI SINI (satu per satu, dipisah):
    A. Apakah parameter ?utm_... yang merusak?
    B. Apakah UKURAN berkas (1,5 MB) yang membuat gagal?
    C. Apakah keduanya tidak berpengaruh, dan penyebabnya lain?

  Caranya: buat <img> di halaman nexshop.cloud untuk TIAP varian, lalu
  tunggu sampai benar-benar selesai (load atau error), dan laporkan
  hasilnya. Jadi bukan menebak -- diukur.
*/

const puppeteer = require("puppeteer-core");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

const UJI = [
    { nama: "IBM_Watson TANPA parameter", url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/22/IBM_Watson.PNG/1280px-IBM_Watson.PNG" },
    { nama: "IBM_Watson DENGAN parameter", url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/22/IBM_Watson.PNG/1280px-IBM_Watson.PNG?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail" },
    { nama: "IBM_Watson versi KECIL (640px)", url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/22/IBM_Watson.PNG/640px-IBM_Watson.PNG" },
    { nama: "Tekken TANPA parameter", url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ec/2019_SEA_Games_Esports_Tekken_7_MAS_vs_INA.jpg/1280px-2019_SEA_Games_Esports_Tekken_7_MAS_vs_INA.jpg" },
    { nama: "Tekken DENGAN parameter", url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ec/2019_SEA_Games_Esports_Tekken_7_MAS_vs_INA.jpg/1280px-2019_SEA_Games_Esports_Tekken_7_MAS_vs_INA.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail" },
    { nama: "Modding TANPA parameter", url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e0/2014_Modding_komputera_01.jpg/1280px-2014_Modding_komputera_01.jpg" },
    { nama: "Modding DENGAN parameter", url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e0/2014_Modding_komputera_01.jpg/1280px-2014_Modding_komputera_01.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail" },
    { nama: "Piala Presiden (YANG BERHASIL)", url: "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b7/Piala_Presiden_Esports_2019_Day_1.jpg/1280px-Piala_Presiden_Esports_2019_Day_1.jpg" }
];

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-dev-shm-usage"]
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1200, height: 800 });

    // Buka halaman NexShop dulu supaya CSP & Referer-nya SAMA seperti pembaca
    await page.goto("https://nexshop.cloud/berita", { waitUntil: "domcontentloaded", timeout: 60000 });
    await new Promise((r) => setTimeout(r, 3000));

    console.log(`\n  ═══ UJI DI DALAM HALAMAN NEXSHOP (CSP & referer sama seperti pembaca) ═══\n`);

    for (const u of UJI) {
        const hasil = await page.evaluate((url) => {
            return new Promise((selesai) => {
                const img = new Image();
                const mulai = Date.now();
                const batas = setTimeout(() => {
                    selesai({ hasil: "TIMEOUT", ms: Date.now() - mulai, lebar: img.naturalWidth });
                }, 20000);
                img.onload = () => {
                    clearTimeout(batas);
                    selesai({ hasil: "LOAD", ms: Date.now() - mulai, lebar: img.naturalWidth, tinggi: img.naturalHeight });
                };
                img.onerror = () => {
                    clearTimeout(batas);
                    selesai({ hasil: "ERROR", ms: Date.now() - mulai, lebar: 0 });
                };
                img.src = url;
            });
        }, u.url);

        const tanda = hasil.hasil === "LOAD" ? "✅" : "❌";
        console.log(`  ${tanda} ${u.nama.padEnd(34)} ${hasil.hasil.padEnd(8)} ${String(hasil.ms).padStart(6)}ms  ${hasil.lebar}x${hasil.tinggi || 0}`);
    }

    // Cek juga: berapa lama gambar 1,5 MB itu benar-benar terunduh
    console.log(`\n  ═══ UKUR WAKTU UNDUH GAMBAR BESAR ═══`);
    const waktu = await page.evaluate(async (url) => {
        const mulai = Date.now();
        try {
            const r = await fetch(url, { mode: "no-cors" });
            return { ms: Date.now() - mulai, status: r.status, tipe: r.type };
        } catch (e) {
            return { ms: Date.now() - mulai, error: e.message.slice(0, 70) };
        }
    }, UJI[1].url);
    console.log(`    fetch dengan parameter: ${JSON.stringify(waktu)}`);

    await browser.close();
})().catch((e) => console.log("  ❌ " + e.message));
