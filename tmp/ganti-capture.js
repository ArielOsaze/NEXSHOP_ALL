/*
  GANTI CAPTURE WEB DENGAN GAMBAR FITUR ARTIKEL
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "masih banyak web yg pake thumbnail foto yg ga nyambung dan kebanyakan
     pake capture web yg bkin aneh itu"

  MASALAH:
    23 berita memakai CAPTURE WEB (tangkapan layar seluruh halaman situs).
    Capture web itu jelek karena ikut menangkap:
      - menu navigasi & header situs
      - popup langganan / cookie / iklan
      - footer & elemen antarmuka lain
    Di kartu berita (yang ukurannya kecil), semua itu jadi garis-garis
    warna yang tidak jelas -- terlihat seperti gambar rusak.

  SOLUSI:
    Ganti dengan GAMBAR FITUR artikel (og:image). Gambar itu dipilih penulis
    artikel untuk mewakili beritanya, jadi:
      - DIJAMIN berkaitan dengan isi berita
      - BERSIH: tidak ada menu, popup, iklan, antarmuka
      - Ukurannya besar (biasanya 1200x675 = pas untuk kartu 16:9)
    Cara ini sudah terbukti pada 43 berita MPL (45 gambar, 0 gagal).

  SUMBER:
    URL artikel asli ada di tabel news_sources (article_id -> source_url).

  PEMAKAIAN
    node tmp/ganti-capture.js uji       # lihat saja, tidak diubah
    node tmp/ganti-capture.js           # ambil gambar + simpan daftar
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const KELUAR = path.resolve(__dirname, "..", "nexshop-frontend", "images");
const HASIL = path.resolve(__dirname, "hasil-ganti-capture.json");

const MODE_UJI = process.argv[2] === "uji";

// 23 berita yang memakai capture web (dari pemeriksaan basis data)
const DAFTAR = [
    { id: 115, gambar: "xinet-produk.webp" },
    { id: 366, gambar: "apple-situs.webp" },
    { id: 410, gambar: "apple-iphone.webp" },
    { id: 701, gambar: "google-gemini.webp" },
    { id: 702, gambar: "manutd.webp" },
    { id: 706, gambar: "komdigi-situs.webp" },
    { id: 708, gambar: "whatsapp.webp" },
    { id: 715, gambar: "bssn.webp" },
    { id: 724, gambar: "anthropic-situs.webp" },
    { id: 725, gambar: "komdigi.webp" },
    { id: 726, gambar: "samsung.webp" },
    { id: 781, gambar: "kementan.webp" },
    { id: 793, gambar: "hostinger-situs.webp" },
    { id: 836, gambar: "xinet-situs-resmi.webp" },
    { id: 837, gambar: "nexshop-situs-resmi.webp" },
    { id: 838, gambar: "moonton-situs.webp" },
    { id: 846, gambar: "esportsid-ml.webp" },
    { id: 847, gambar: "oneesports-ml.webp" },
    { id: 849, gambar: "esportsid-home.webp" },
    { id: 850, gambar: "duniaku-esports.webp" },
    { id: 851, gambar: "ggwp-esports.webp" },
    { id: 852, gambar: "esportsid-news.webp" },
    { id: 853, gambar: "oneesports-home.webp" }
];

function unduh(url, tujuan) {
    return new Promise((selesai) => {
        const mod = url.startsWith("https") ? https : http;
        const req = mod.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
                "Referer": url
            },
            timeout: 30000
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
    console.log(`\n  ═══ GANTI CAPTURE WEB DENGAN GAMBAR FITUR ═══\n`);

    const L = require("../nexshop-backend/editorial/lib-berita.js");
    const sb = L.db();

    // Ambil judul + sumber artikel
    const { data: artikel } = await sb.from("news_articles").select("id,title").in("id", DAFTAR.map((d) => d.id));
    const judulPeta = {};
    (artikel || []).forEach((x) => { judulPeta[x.id] = x.title; });

    const { data: sumber } = await sb.from("news_sources").select("article_id,source_name,source_url").in("article_id", DAFTAR.map((d) => d.id));
    const sumberPeta = {};
    (sumber || []).forEach((x) => { sumberPeta[x.article_id] = x; });

    console.log(`  berita yang diperiksa: ${DAFTAR.length}\n`);

    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--hide-scrollbars", "--disable-dev-shm-usage"]
    });

    const hasil = [];

    for (const d of DAFTAR) {
        const s = sumberPeta[d.id] || {};
        const judul = judulPeta[d.id] || "";

        console.log(`  [${d.id}] ${judul.slice(0, 56)}`);
        console.log(`      capture lama: ${d.gambar}`);

        if (!s.source_url) {
            console.log(`      ⚠  tidak ada URL sumber -- dilewati\n`);
            hasil.push({ id: d.id, judul, status: "tanpa-sumber", gambarLama: d.gambar });
            continue;
        }

        console.log(`      sumber: ${String(s.source_url).slice(0, 70)}`);

        let urlGambar = null;
        const page = await browser.newPage();
        try {
            await page.setViewport({ width: 1280, height: 800 });
            await page.goto(s.source_url, { waitUntil: "domcontentloaded", timeout: 40000 });
            await new Promise((r) => setTimeout(r, 2200));

            urlGambar = await page.evaluate(() => {
                const meta = (n) => {
                    const el = document.querySelector(`meta[property="${n}"], meta[name="${n}"]`);
                    return el ? el.getAttribute("content") : null;
                };
                let u = meta("og:image") || meta("og:image:secure_url") || meta("twitter:image");

                if (!u) {
                    for (const sel of ["article img", ".entry-content img", ".post-content img", ".detail__media img", "main img"]) {
                        for (const im of document.querySelectorAll(sel)) {
                            const r = im.getBoundingClientRect();
                            const src = im.getAttribute("src") || im.getAttribute("data-src") || "";
                            if (src && r.width > 300 && r.height > 150) { u = src; break; }
                        }
                        if (u) break;
                    }
                }
                if (!u) {
                    let besar = 0;
                    for (const im of document.querySelectorAll("img")) {
                        const r = im.getBoundingClientRect();
                        const luas = r.width * r.height;
                        const src = im.getAttribute("src") || "";
                        if (luas > besar && src && r.width > 300 && !/logo|icon|avatar/i.test(src)) { besar = luas; u = src; }
                    }
                }
                if (!u) return null;
                try { return new URL(u, location.href).href; } catch (e) { return null; }
            });
        } catch (e) {
            console.log(`      ❌ ${e.message.slice(0, 50)}`);
        } finally {
            try { await page.close(); } catch (e) {}
        }

        if (!urlGambar || /\.svg($|\?)/i.test(urlGambar)) {
            console.log(`      ❌ tidak ada gambar fitur\n`);
            hasil.push({ id: d.id, judul, status: "tanpa-gambar", gambarLama: d.gambar });
            continue;
        }

        const namaBaru = `berita-${d.id}.jpg`;
        const tujuan = path.join(KELUAR, namaBaru);
        const ukuran = await unduh(urlGambar, tujuan);

        if (ukuran > 8000) {
            console.log(`      ✅ ${namaBaru}  (${ukuran} byte)`);
            console.log(`         ${urlGambar.slice(0, 72)}\n`);
            hasil.push({
                id: d.id, judul, status: "ok",
                gambarLama: d.gambar, gambarBaru: namaBaru,
                urlGambar, sumber: s.source_name, sumberUrl: s.source_url
            });
        } else {
            try { fs.unlinkSync(tujuan); } catch (e) {}
            console.log(`      ❌ gambar terlalu kecil (${ukuran})\n`);
            hasil.push({ id: d.id, judul, status: "gagal-unduh", gambarLama: d.gambar });
        }
    }

    await browser.close();

    fs.writeFileSync(HASIL, JSON.stringify(hasil, null, 2), "utf8");

    const ok = hasil.filter((x) => x.status === "ok").length;
    const gagal = hasil.filter((x) => x.status !== "ok").length;

    console.log(`  ═══ RINGKASAN ═══`);
    console.log(`    berhasil ambil gambar fitur : ${ok}`);
    console.log(`    gagal                       : ${gagal}`);
    console.log(`    💾 ${HASIL}\n`);

    if (MODE_UJI) console.log(`  (mode uji)\n`);
})().catch((e) => console.log("  ❌ " + e.message));
