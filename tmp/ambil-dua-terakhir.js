/*
  AMBIL GAMBAR FITUR UNTUK 2 BERITA TERAKHIR (846, 847)
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "masih banyak web yg pake thumbnail foto yg ga nyambung dan kebanyakan
     pake capture web yg bkin aneh itu"

  SISA 2 BERITA (Tribun News memblokir pengambilan og:image):
    [846] ONIC Kairi Beberkan Alasan Pemain Filipina Tampil Apik di MPL ID
    [847] Juara MPL SG dari Masa ke Masa, Hanya Didominasi Dua Tim Saja

  SUMBER PENGGANTI yang sudah diuji dan berhasil:
    [846] One Esports -> foto Kairi (pemain ONIC PH) -- persis tokoh
          yang dibahas di beritanya
    [847] Moonton (situs resmi Mobile Legends) -> halaman berita MPL

  PEMAKAIAN
    node tmp/ambil-dua-terakhir.js
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const KELUAR = path.resolve(__dirname, "..", "nexshop-frontend", "images");

function unduh(url, tujuan) {
    return new Promise((selesai) => {
        const mod = url.startsWith("https") ? https : http;
        const req = mod.get(url, {
            headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36" },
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

const TARGET = [
    {
        id: 846,
        judul: "ONIC Kairi Beberkan Alasan Pemain Filipina Tampil Apik di MPL ID Season 11",
        url: "https://www.oneesports.id/mobile-legends/onic-kairi/",
        sumber: "One Esports ID",
        keterangan: "foto Kairi (pemain ONIC PH) — tokoh yang dibahas di berita"
    },
    {
        id: 847,
        judul: "Juara MPL SG dari Masa ke Masa, Hanya Didominasi Dua Tim Saja",
        url: "https://m.mobilelegends.com/en/news",
        sumber: "Moonton (situs resmi Mobile Legends)",
        keterangan: "halaman berita resmi Mobile Legends"
    }
];

(async () => {
    console.log(`\n  ═══ AMBIL GAMBAR 2 BERITA TERAKHIR ═══\n`);

    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--hide-scrollbars", "--disable-dev-shm-usage"]
    });

    const hasil = [];

    for (const t of TARGET) {
        console.log(`  [${t.id}] ${t.judul.slice(0, 56)}`);
        console.log(`      sumber: ${t.sumber}`);
        console.log(`      catatan: ${t.keterangan}`);

        let urlGambar = null;
        const page = await browser.newPage();
        try {
            await page.setViewport({ width: 1280, height: 800 });
            await page.goto(t.url, { waitUntil: "domcontentloaded", timeout: 45000 });
            await new Promise((r) => setTimeout(r, 2800));

            urlGambar = await page.evaluate(() => {
                const meta = (n) => {
                    const e = document.querySelector(`meta[property="${n}"], meta[name="${n}"]`);
                    return e ? e.getAttribute("content") : null;
                };
                let u = meta("og:image") || meta("og:image:secure_url") || meta("twitter:image");
                if (!u) {
                    for (const sel of ["article img", ".entry-content img", "main img", ".news-list img", ".content img"]) {
                        for (const im of document.querySelectorAll(sel)) {
                            const r = im.getBoundingClientRect();
                            const s = im.getAttribute("src") || im.getAttribute("data-src") || "";
                            if (s && r.width > 300 && r.height > 150) { u = s; break; }
                        }
                        if (u) break;
                    }
                }
                if (!u) {
                    let besar = 0;
                    for (const im of document.querySelectorAll("img")) {
                        const r = im.getBoundingClientRect();
                        const l = r.width * r.height;
                        const s = im.getAttribute("src") || im.getAttribute("data-src") || "";
                        if (l > besar && s && r.width > 300 && !/logo|icon|avatar/i.test(s)) { besar = l; u = s; }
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
            console.log(`      ❌ tidak ada gambar\n`);
            continue;
        }

        const namaBaru = `berita-${t.id}.jpg`;
        const tujuan = path.join(KELUAR, namaBaru);
        const ukuran = await unduh(urlGambar, tujuan);

        if (ukuran > 8000) {
            console.log(`      ✅ ${namaBaru} (${ukuran} byte)`);
            console.log(`         ${urlGambar.slice(0, 74)}\n`);
            hasil.push({ id: t.id, judul: t.judul, gambarBaru: namaBaru, urlGambar, sumber: t.sumber, sumberUrl: t.url, status: "ok" });
        } else {
            try { fs.unlinkSync(tujuan); } catch (e) {}
            console.log(`      ❌ terlalu kecil (${ukuran})\n`);
        }
    }

    await browser.close();

    fs.writeFileSync(path.resolve(__dirname, "hasil-dua-terakhir.json"), JSON.stringify(hasil, null, 2), "utf8");
    console.log(`  berhasil: ${hasil.length} dari ${TARGET.length}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
