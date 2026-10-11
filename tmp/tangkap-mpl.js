/*
  LANGKAH 2: TANGKAP HALAMAN SUMBER SETIAP BERITA MPL
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "banyttakin mpl id"
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"

  KENAPA CARA INI:
    Foto MLBB TIDAK ADA di Wikimedia Commons (diuji berkali-kali: hasil null
    atau melenceng -- bendera polisi, stasiun kereta Argentina, botol soda).
    Satu-satunya gambar yang DIJAMIN berkaitan dengan isi berita adalah
    TANGKAPAN HALAMAN SUMBER berita itu sendiri -- halaman itu memang
    membahas berita yang sama, jadi gambarnya pasti nyambung.

  ATURAN:
    - Rasio 16:9 (sama dengan kartu di portal) supaya tidak terdistorsi
    - Tutup dialog cookie/persetujuan dulu supaya tidak menutupi konten
    - Tunggu sampai gambar benar-benar termuat
    - Ukuran wajar (bukan halaman penuh yang panjang)

  PEMAKAIAN
    node tmp/tangkap-mpl.js 1 23      # tangkap nomor 1-23
    node tmp/tangkap-mpl.js 24 45     # tangkap nomor 24-45
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");
const path = require("path");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BAHAN = path.resolve(__dirname, "..", "nexshop-backend", "editorial", "bahan-mpl.json");
const KELUAR = path.resolve(__dirname, "..", "nexshop-frontend", "images");

const DARI = parseInt(process.argv[2], 10) || 1;
const SAMPAI = parseInt(process.argv[3], 10) || 23;

async function tangkap(browser, url, berkas) {
    const page = await browser.newPage();
    try {
        await page.setViewport({ width: 1280, height: 720 });
        await page.setCacheEnabled(false);

        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 40000 });
        await new Promise((r) => setTimeout(r, 2500));

        // Tutup dialog cookie / persetujuan / iklan
        await page.evaluate(() => {
            const kata = ["terima", "accept", "setuju", "agree", "ok", "got it", "mengerti", "tutup", "close", "lanjutkan"];
            document.querySelectorAll("button, a, [role='button'], .close, .modal-close").forEach((el) => {
                const t = (el.textContent || "").trim().toLowerCase();
                const c = String(el.className || "").toLowerCase();
                const a = String(el.getAttribute("aria-label") || "").toLowerCase();
                const cocok = kata.some((k) => t === k || t.startsWith(k)) || /close|dismiss|tutup/.test(c + " " + a);
                if (cocok && el.offsetParent !== null) {
                    try { el.click(); } catch (e) {}
                }
            });
            // Buang lapisan yang menutupi seluruh layar
            document.querySelectorAll("div, section, aside").forEach((el) => {
                const s = getComputedStyle(el);
                const z = parseInt(s.zIndex || "0", 10);
                const luas = el.getBoundingClientRect().width * el.getBoundingClientRect().height;
                const layar = window.innerWidth * window.innerHeight;
                if ((s.position === "fixed" || s.position === "absolute") && z > 500 && luas > layar * 0.5) {
                    const t = (el.textContent || "").toLowerCase();
                    if (/cookie|consent|persetujuan|privacy|iklan|subscribe|newsletter/.test(t)) {
                        el.style.display = "none";
                    }
                }
            });
        });
        await new Promise((r) => setTimeout(r, 900));

        // Tunggu gambar utama termuat
        await page.evaluate(async () => {
            const img = [...document.querySelectorAll("img")].filter((i) => {
                const r = i.getBoundingClientRect();
                return r.width > 240 && r.height > 120 && r.top < window.innerHeight * 1.4;
            });
            await Promise.all(img.slice(0, 6).map((i) => i.decode().catch(() => {})));
        });
        await new Promise((r) => setTimeout(r, 1200));

        // Buang iklan / elemen lengket yang mengganggu
        await page.evaluate(() => {
            document.querySelectorAll("[class*='ads'], [id*='ads'], [class*='popup'], [class*='sticky'], [class*='float']").forEach((el) => {
                const r = el.getBoundingClientRect();
                if (r.width > window.innerWidth * 0.6 && r.height > 100) el.style.display = "none";
            });
        });
        await new Promise((r) => setTimeout(r, 400));

        await page.screenshot({ path: berkas, type: "webp", quality: 82, clip: { x: 0, y: 0, width: 1280, height: 720 } });

        const ukuran = fs.statSync(berkas).size;
        await page.close();
        return ukuran;
    } catch (e) {
        try { await page.close(); } catch (x) {}
        return -1;
    }
}

(async () => {
    const bahan = JSON.parse(fs.readFileSync(BAHAN, "utf8"));
    console.log(`\n  ═══ LANGKAH 2: TANGKAP HALAMAN SUMBER MPL (${DARI}-${SAMPAI}) ═══\n`);

    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--hide-scrollbars", "--disable-http-cache", "--disable-dev-shm-usage"]
    });

    let ok = 0, gagal = 0;

    for (let i = DARI - 1; i < Math.min(SAMPAI, bahan.length); i++) {
        const b = bahan[i];
        const nomor = String(i + 1).padStart(2, "0");
        const berkas = path.join(KELUAR, `mpl-${nomor}.webp`);

        const ukuran = await tangkap(browser, b.url, berkas);

        if (ukuran > 4000) {
            ok++;
            console.log(`  ✅ ${nomor} ${String(ukuran).padStart(6)} byte  ${b.judul.slice(0, 52)}`);
        } else {
            gagal++;
            console.log(`  ❌ ${nomor} ${ukuran < 0 ? "gagal" : ukuran + " byte"}  ${b.judul.slice(0, 52)}`);
        }

        await new Promise((r) => setTimeout(r, 600));
    }

    await browser.close();
    console.log(`\n  berhasil: ${ok} | gagal: ${gagal}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
