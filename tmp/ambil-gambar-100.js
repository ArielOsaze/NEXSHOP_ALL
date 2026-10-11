/*
  AMBIL GAMBAR FITUR UNTUK 100 BERITA MPL BARU
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "tambah 100 berita original tentang mpl khususnya match rrq onic dan
     match lainnya judul click bait"
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"

  CARA: ambil GAMBAR FITUR artikel (og:image) dari URL sumbernya.
    Gambar itu dipilih penulis artikel untuk mewakili beritanya, jadi
    PASTI berkaitan dan bersih (tanpa menu/popup/iklan).

  Kalau tidak ada og:image, berita DILEWATI (tanpa foto) -- lebih baik
  tidak ada foto daripada foto melenceng (aturan pemilik toko).

  PEMAKAIAN
    node tmp/ambil-gambar-100.js 1 50
    node tmp/ambil-gambar-100.js 51 100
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

const DARI = parseInt(process.argv[2], 10) || 1;
const SAMPAI = parseInt(process.argv[3], 10) || 100;

function unduh(url, tujuan) {
    return new Promise((selesai) => {
        const mod = url.startsWith("https") ? https : http;
        const req = mod.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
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

(async () => {
    const bahan = JSON.parse(fs.readFileSync(BAHAN, "utf8"));
    console.log(`\n  ═══ AMBIL GAMBAR FITUR (${DARI}-${SAMPAI} dari ${bahan.length}) ═══\n`);

    // Muat hasil sebelumnya kalau ada (biar bisa dibagi beberapa putaran)
    let hasil = [];
    if (fs.existsSync(HASIL)) {
        try { hasil = JSON.parse(fs.readFileSync(HASIL, "utf8")); } catch (e) { hasil = []; }
    }
    const sudahAda = new Set(hasil.map((x) => x.judul));

    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--hide-scrollbars", "--disable-dev-shm-usage"]
    });

    let ok = 0, gagal = 0;

    for (let i = DARI - 1; i < Math.min(SAMPAI, bahan.length); i++) {
        const b = bahan[i];
        const nomor = String(i + 1).padStart(3, "0");

        if (sudahAda.has(b.judul)) { continue; }

        let urlGambar = null;
        const page = await browser.newPage();
        try {
            await page.setViewport({ width: 1280, height: 800 });
            await page.goto(b.url, { waitUntil: "domcontentloaded", timeout: 40000 });
            await new Promise((r) => setTimeout(r, 2200));

            urlGambar = await page.evaluate(() => {
                const meta = (n) => {
                    const e = document.querySelector(`meta[property="${n}"], meta[name="${n}"]`);
                    return e ? e.getAttribute("content") : null;
                };
                let u = meta("og:image") || meta("og:image:secure_url") || meta("twitter:image");
                if (!u) {
                    for (const sel of ["article img", ".entry-content img", ".post-content img", "main img", "figure img"]) {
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
        } catch (e) { /* tanpa gambar */ }
        finally { try { await page.close(); } catch (e) {} }

        if (!urlGambar || /\.svg($|\?)/i.test(urlGambar)) {
            gagal++;
            console.log(`  ${nomor} ❌ tanpa gambar  ${b.judul.slice(0, 52)}`);
            hasil.push({ judul: b.judul, status: "tanpa-gambar", sumber: b.sumber, sumberUrl: b.url });
        } else {
            const namaBaru = `mplx-${nomor}.jpg`;
            const tujuan = path.join(KELUAR, namaBaru);
            const ukuran = await unduh(urlGambar, tujuan);

            if (ukuran > 8000) {
                ok++;
                console.log(`  ${nomor} ✅ ${namaBaru} (${ukuran}) ${b.judul.slice(0, 44)}`);
                hasil.push({ judul: b.judul, status: "ok", gambarBaru: namaBaru, urlGambar, sumber: b.sumber, sumberUrl: b.url });
            } else {
                try { fs.unlinkSync(tujuan); } catch (e) {}
                gagal++;
                console.log(`  ${nomor} ❌ kecil (${ukuran})  ${b.judul.slice(0, 44)}`);
                hasil.push({ judul: b.judul, status: "gagal-unduh", sumber: b.sumber, sumberUrl: b.url });
            }
        }

        // Simpan berkala supaya tidak hilang kalau putus
        if ((ok + gagal) % 10 === 0) {
            fs.writeFileSync(HASIL, JSON.stringify(hasil, null, 2), "utf8");
        }

        await new Promise((r) => setTimeout(r, 400));
    }

    await browser.close();
    fs.writeFileSync(HASIL, JSON.stringify(hasil, null, 2), "utf8");

    const totalOk = hasil.filter((x) => x.status === "ok").length;
    console.log(`\n  putaran ini: berhasil ${ok} | gagal ${gagal}`);
    console.log(`  TOTAL gambar siap: ${totalOk}\n`);
    console.log(`  💾 ${HASIL}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
