/*
  AMBIL GAMBAR LANGSUNG DARI URL ARTIKEL (PARALEL, CEPAT)
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "tambah 100 berita original tentang mpl khususnya match rrq onic dan
     match lainnya judul click bait"

  MASALAH:
    - Cara RSS gagal: feed hanya memuat 10 artikel TERBARU, sedangkan
      bahan-100.json memuat artikel lama juga (sudah keluar dari feed).
    - Cara Chrome satu-per-satu terlalu lambat (70 detik/halaman).

  CARA INI:
    Buka URL artikel dengan Chrome, tapi 4 SEKALIGUS (paralel) dan TANPA
    menunggu networkidle -- cukup baca <meta og:image> setelah DOM siap.
    Og:image ada di HTML awal (server-side) untuk WordPress, jadi tidak
    perlu menunggu JavaScript.

    Tambahan: pakai request interception -- BLOKIR gambar/font/CSS supaya
    halaman jauh lebih cepat dimuat (kita cuma butuh HTML-nya).

  PEMAKAIAN
    node tmp/ambil-cepat.js
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BAHAN = path.resolve(__dirname, "..", "nexshop-backend", "editorial", "bahan-100.json");
const KELUAR = path.resolve(__dirname, "..", "nexshop-frontend", "images");
const HASIL = path.resolve(__dirname, "hasil-100.json");

const PARALEL = 4;

function unduh(url, tujuan) {
    return new Promise((selesai) => {
        const mod = url.startsWith("https") ? https : http;
        const req = mod.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
                "Referer": url
            },
            timeout: 30000
        }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume(); return unduh(res.headers.location, tujuan).then(selesai);
            }
            if (res.statusCode !== 200) { res.resume(); return selesai(-1); }
            const p = fs.createWriteStream(tujuan);
            res.pipe(p);
            p.on("finish", () => { p.close(); selesai(fs.statSync(tujuan).size); });
        });
        req.on("error", () => selesai(-1));
        req.on("timeout", () => { req.destroy(); selesai(-1); });
    });
}

// Ambil og:image dari satu artikel
async function ambilSatu(browser, url) {
    const page = await browser.newPage();
    try {
        // Blokir gambar/font/CSS -- kita hanya butuh HTML
        await page.setRequestInterception(true);
        page.on("request", (req) => {
            const t = req.resourceType();
            if (t === "image" || t === "font" || t === "stylesheet" || t === "media") {
                req.abort().catch(() => {});
            } else {
                req.continue().catch(() => {});
            }
        });

        await page.setViewport({ width: 1024, height: 700 });
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 35000 });
        await new Promise((r) => setTimeout(r, 1200));

        const u = await page.evaluate(() => {
            const meta = (n) => {
                const e = document.querySelector(`meta[property="${n}"], meta[name="${n}"]`);
                return e ? e.getAttribute("content") : null;
            };
            let g = meta("og:image") || meta("og:image:secure_url") || meta("twitter:image");
            if (!g) {
                const l = document.querySelector("link[rel='image_src']");
                if (l) g = l.getAttribute("href");
            }
            if (!g) return null;
            try { return new URL(g, location.href).href; } catch (e) { return null; }
        });

        return u;
    } catch (e) {
        return null;
    } finally {
        try { await page.close(); } catch (e) {}
    }
}

(async () => {
    const bahan = JSON.parse(fs.readFileSync(BAHAN, "utf8"));
    let hasil = [];
    if (fs.existsSync(HASIL)) {
        try { hasil = JSON.parse(fs.readFileSync(HASIL, "utf8")); } catch (e) { hasil = []; }
    }
    const sudahOk = new Set(hasil.filter((x) => x.status === "ok").map((x) => x.judul));

    const perlu = bahan
        .map((b, i) => ({ ...b, nomor: String(i + 1).padStart(3, "0") }))
        .filter((b) => !sudahOk.has(b.judul));

    console.log(`\n  ═══ AMBIL GAMBAR CEPAT (${perlu.length} berita, ${PARALEL} paralel) ═══\n`);

    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--hide-scrollbars", "--disable-dev-shm-usage", "--blink-settings=imagesEnabled=false"]
    });

    let ok = 0, gagal = 0;
    const waktuMulai = Date.now();

    for (let i = 0; i < perlu.length; i += PARALEL) {
        const kelompok = perlu.slice(i, i + PARALEL);

        const urlGambarList = await Promise.all(kelompok.map((b) => ambilSatu(browser, b.url)));

        for (let k = 0; k < kelompok.length; k++) {
            const b = kelompok[k];
            const urlGambar = urlGambarList[k];

            if (!urlGambar || /\.svg($|\?)/i.test(urlGambar)) {
                gagal++;
                console.log(`  ${b.nomor} ❌ tanpa gambar  ${b.judul.slice(0, 46)}`);
                hasil.push({ judul: b.judul, status: "tanpa-gambar", sumber: b.sumber, sumberUrl: b.url });
                continue;
            }

            const namaBaru = `mplx-${b.nomor}.jpg`;
            const tujuan = path.join(KELUAR, namaBaru);
            const ukuran = await unduh(urlGambar, tujuan);

            if (ukuran > 8000) {
                ok++;
                console.log(`  ${b.nomor} ✅ ${namaBaru} (${ukuran})  ${b.judul.slice(0, 40)}`);
                hasil.push({ judul: b.judul, status: "ok", gambarBaru: namaBaru, urlGambar, sumber: b.sumber, sumberUrl: b.url });
            } else {
                try { fs.unlinkSync(tujuan); } catch (e) {}
                gagal++;
                console.log(`  ${b.nomor} ❌ kecil (${ukuran})  ${b.judul.slice(0, 40)}`);
                hasil.push({ judul: b.judul, status: "gagal-unduh", sumber: b.sumber, sumberUrl: b.url });
            }
        }

        fs.writeFileSync(HASIL, JSON.stringify(hasil, null, 2), "utf8");

        const menit = ((Date.now() - waktuMulai) / 60000).toFixed(1);
        console.log(`  --- ${ok + gagal}/${perlu.length} selesai, ${menit} menit ---\n`);
    }

    await browser.close();
    fs.writeFileSync(HASIL, JSON.stringify(hasil, null, 2), "utf8");

    const totalOk = hasil.filter((x) => x.status === "ok").length;
    console.log(`  putaran ini: berhasil ${ok} | gagal ${gagal}`);
    console.log(`  TOTAL gambar siap: ${totalOk} dari ${bahan.length}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
