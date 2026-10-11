/*
  AMBIL FOTO UNTUK BERITA IHSG [518] DARI SUMBER KATADATA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"

  MASALAH BERITA [518] "IHSG Ditutup Naik 1,04%":
    Percobaan 1: Hutan Kota GBK         -> taman, bukan bursa
    Percobaan 2: Chicago Stock Exchange -> bursa Amerika, bukan Indonesia
    Percobaan 3: ojol di depan BEI      -> fokusnya ojol, bukan bursa
    Percobaan 4: kategori Wikimedia BEI -> tidak ada kategori

  PENDEKATAN BARU:
    Sumber aslinya adalah KATADATA. Katadata memuat gambar fitur (og:image)
    di halamannya. Masalahnya halaman itu lambat dimuat karena JavaScript,
    jadi kita pakai "domcontentloaded" (bukan networkidle2) + tunggu manual,
    lalu baca og:image yang MUNCUL SETELAH JavaScript jalan.

  PEMAKAIAN
    node tmp/ambil-katadata.js
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");
const path = require("path");
const https = require("https");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const KELUAR = path.resolve(__dirname, "..", "nexshop-frontend", "images");

const TARGET = [
    {
        id: 518,
        judul: "IHSG Ditutup Naik 1,04%, Ada Crossing Jumbo di Saham VICI",
        url: "https://katadata.co.id/finansial/bursa/6ac8bb6054a19/ihsg-ditutup-naik-1-04-ada-crossing-jumbo-di-saham-vici-dooh-hingga-smma"
    }
];

function unduh(url, tujuan) {
    return new Promise((selesai) => {
        const mod = url.startsWith("https") ? https : require("http");
        const req = mod.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                "Referer": "https://katadata.co.id/"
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

(async () => {
    console.log(`\n  ═══ AMBIL FOTO DARI KATADATA ═══\n`);

    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--hide-scrollbars", "--disable-dev-shm-usage"]
    });

    const hasil = [];

    for (const t of TARGET) {
        console.log(`  [${t.id}] ${t.judul.slice(0, 56)}`);

        let urlGambar = null;
        const page = await browser.newPage();
        try {
            await page.setUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36");
            await page.setViewport({ width: 1280, height: 800 });

            // domcontentloaded -- jangan tunggu networkidle (Katadata lambat)
            await page.goto(t.url, { waitUntil: "domcontentloaded", timeout: 45000 });
            await new Promise((r) => setTimeout(r, 6000));

            // Gulir sedikit supaya gambar lazy-load terpicu
            await page.evaluate(() => window.scrollBy(0, 600));
            await new Promise((r) => setTimeout(r, 2500));

            urlGambar = await page.evaluate(() => {
                const meta = (n) => {
                    const e = document.querySelector(`meta[property="${n}"], meta[name="${n}"]`);
                    return e ? e.getAttribute("content") : null;
                };
                let u = meta("og:image") || meta("og:image:secure_url") || meta("twitter:image");

                if (!u) {
                    for (const sel of ["article img", ".content img", ".detail img", "figure img", "main img"]) {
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

        if (!urlGambar) { console.log(`      ❌ tidak ada gambar\n`); continue; }

        console.log(`      ${urlGambar.slice(0, 76)}`);

        const namaBaru = `berita-${t.id}.jpg`;
        const tujuan = path.join(KELUAR, namaBaru);
        const ukuran = await unduh(urlGambar, tujuan);

        if (ukuran > 15000) {
            console.log(`      ✅ ${namaBaru} (${ukuran} byte)\n`);
            hasil.push({
                id: t.id, judul: t.judul, status: "ok", gambarBaru: namaBaru,
                sumber: "Katadata", sumberUrl: t.url
            });
        } else {
            try { fs.unlinkSync(tujuan); } catch (e) {}
            console.log(`      ❌ terlalu kecil (${ukuran})\n`);
        }
    }

    await browser.close();

    fs.writeFileSync(path.resolve(__dirname, "hasil-katadata.json"), JSON.stringify(hasil, null, 2), "utf8");
    console.log(`  berhasil: ${hasil.length} dari ${TARGET.length}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
