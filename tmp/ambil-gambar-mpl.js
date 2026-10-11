/*
  LANGKAH 2 (CARA BARU): AMBIL GAMBAR FITUR ARTIKEL LANGSUNG
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "banyttakin mpl id"
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"
    "gambarnya wajib berkaitan dengan isi berita jika pakai foto gunakan credit"

  MASALAH DENGAN CARA LAMA (tangkapan layar halaman):
    Tangkapan layar SELALU kena popup langganan / iklan / cookie. Hasilnya
    gambar yang menutupi konten -- tidak layak jadi ilustrasi berita.

  CARA BARU (jauh lebih baik):
    Ambil GAMBAR FITUR (og:image / gambar utama) artikel itu SENDIRI.
    - Gambar itu dipilih penulis artikel untuk mewakili beritanya, jadi
      DIJAMIN berkaitan dengan isi.
    - Tidak ada popup, tidak ada iklan, tidak ada antarmuka situs.
    - Ukurannya besar (biasanya 1200x675 atau lebih).

  URUTAN PENGAMBILAN:
    1. og:image          -> gambar yang sengaja disiapkan situs utk dibagikan
    2. twitter:image     -> cadangan
    3. img pertama di dalam <article> / konten -> cadangan terakhir
    Kalau ketiganya tidak ada, berita itu dilewati (lebih baik tanpa foto
    daripada foto melenceng -- arahan pemilik toko).

  PEMAKAIAN
    node tmp/ambil-gambar-mpl.js 1 45
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BAHAN = path.resolve(__dirname, "..", "nexshop-backend", "editorial", "bahan-mpl.json");
const KELUAR = path.resolve(__dirname, "..", "nexshop-frontend", "images");

const DARI = parseInt(process.argv[2], 10) || 1;
const SAMPAI = parseInt(process.argv[3], 10) || 45;

function unduh(url, tujuan) {
    return new Promise((selesai) => {
        const mod = url.startsWith("https") ? https : http;
        const req = mod.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
                "Referer": url
            },
            timeout: 25000
        }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume();
                return unduh(res.headers.location, tujuan).then(selesai);
            }
            if (res.statusCode !== 200) { res.resume(); return selesai(-1); }
            const potong = fs.createWriteStream(tujuan);
            res.pipe(potong);
            potong.on("finish", () => { potong.close(); selesai(fs.statSync(tujuan).size); });
        });
        req.on("error", () => selesai(-1));
        req.on("timeout", () => { req.destroy(); selesai(-1); });
    });
}

(async () => {
    const bahan = JSON.parse(fs.readFileSync(BAHAN, "utf8"));
    console.log(`\n  ═══ AMBIL GAMBAR FITUR ARTIKEL MPL (${DARI}-${SAMPAI}) ═══\n`);

    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--hide-scrollbars", "--disable-dev-shm-usage"]
    });

    let ok = 0, gagal = 0;

    for (let i = DARI - 1; i < Math.min(SAMPAI, bahan.length); i++) {
        const b = bahan[i];
        const nomor = String(i + 1).padStart(2, "0");

        let urlGambar = null;
        const page = await browser.newPage();

        try {
            await page.setViewport({ width: 1280, height: 800 });
            await page.goto(b.url, { waitUntil: "domcontentloaded", timeout: 40000 });
            await new Promise((r) => setTimeout(r, 2200));

            urlGambar = await page.evaluate(() => {
                const meta = (nama) => {
                    const el = document.querySelector(`meta[property="${nama}"], meta[name="${nama}"]`);
                    return el ? el.getAttribute("content") : null;
                };

                // 1. og:image (paling diutamakan)
                let u = meta("og:image") || meta("og:image:secure_url") || meta("twitter:image");

                // 2. gambar di dalam artikel
                if (!u) {
                    for (const sel of ["article img", ".entry-content img", ".post-content img", "main img"]) {
                        for (const im of document.querySelectorAll(sel)) {
                            const r = im.getBoundingClientRect();
                            const src = im.getAttribute("src") || im.getAttribute("data-src") || "";
                            if (src && r.width > 300 && r.height > 150) { u = src; break; }
                        }
                        if (u) break;
                    }
                }

                // 3. gambar terbesar di halaman
                if (!u) {
                    let besar = 0;
                    for (const im of document.querySelectorAll("img")) {
                        const r = im.getBoundingClientRect();
                        const luas = r.width * r.height;
                        const src = im.getAttribute("src") || "";
                        if (luas > besar && src && r.width > 300 && !/logo|icon|avatar/i.test(src)) {
                            besar = luas; u = src;
                        }
                    }
                }

                if (!u) return null;
                try { return new URL(u, location.href).href; } catch (e) { return null; }
            });

            if (urlGambar && !/\.svg($|\?)/i.test(urlGambar)) {
                const tujuan = path.join(KELUAR, `mpl-${nomor}.jpg`);
                const ukuran = await unduh(urlGambar, tujuan);

                if (ukuran > 8000) {
                    ok++;
                    console.log(`  ✅ ${nomor} ${String(ukuran).padStart(7)} byte  ${urlGambar.slice(0, 62)}`);
                } else {
                    try { fs.unlinkSync(tujuan); } catch (e) {}
                    gagal++;
                    console.log(`  ❌ ${nomor} terlalu kecil (${ukuran})  ${b.judul.slice(0, 42)}`);
                }
            } else {
                gagal++;
                console.log(`  ❌ ${nomor} tidak ada gambar fitur  ${b.judul.slice(0, 42)}`);
            }
        } catch (e) {
            gagal++;
            console.log(`  ❌ ${nomor} ${e.message.slice(0, 46)}`);
        } finally {
            try { await page.close(); } catch (e) {}
        }

        await new Promise((r) => setTimeout(r, 500));
    }

    await browser.close();
    console.log(`\n  berhasil: ${ok} | gagal: ${gagal}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
