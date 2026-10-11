/*
  AMBIL GAMBAR UNTUK BERITA ESPORTSNESIA (butuh JavaScript)
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "tambah 100 berita original tentang mpl khususnya match rrq onic dan
     match lainnya judul click bait"

  MASALAH:
    20 berita dari Esportsnesia gagal diambil gambarnya saat memakai
    "domcontentloaded" -- halaman Esportsnesia memuat og:image LEWAT
    JAVASCRIPT, jadi saat DOM selesai tapi JS belum jalan, meta og:image
    belum ada di DOM.

  PERBAIKAN:
    - Pakai "networkidle2" (tunggu jaringan tenang, JS sudah jalan)
    - Tunggu lebih lama (4 detik) + gulir halaman
    - Cek og:image BERKALI-KALI (5x percobaan dengan jeda) supaya JS
      sempat menuliskan meta-nya

  PEMAKAIAN
    node tmp/ambil-gambar-esportsnesia.js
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
    let hasil = JSON.parse(fs.readFileSync(HASIL, "utf8"));

    const sudahOk = new Set(hasil.filter((x) => x.status === "ok").map((x) => x.judul));
    const perluUlang = bahan.filter((b) => !sudahOk.has(b.judul));

    console.log(`\n  ═══ AMBIL GAMBAR ULANG (${perluUlang.length} berita) ═══\n`);

    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--hide-scrollbars", "--disable-dev-shm-usage"]
    });

    let ok = 0, gagal = 0;

    for (let i = 0; i < perluUlang.length; i++) {
        const b = perluUlang[i];
        const nomorAsli = bahan.findIndex((x) => x.judul === b.judul) + 1;
        const nomor = String(nomorAsli).padStart(3, "0");

        let urlGambar = null;
        const page = await browser.newPage();
        try {
            await page.setUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36");
            await page.setViewport({ width: 1366, height: 900 });

            // networkidle2: tunggu JS selesai jalan
            await page.goto(b.url, { waitUntil: "networkidle2", timeout: 55000 }).catch(() => {});
            await new Promise((r) => setTimeout(r, 4000));

            // Gulir supaya lazy-load terpicu
            await page.evaluate(async () => {
                for (let k = 0; k < 4; k++) {
                    window.scrollBy(0, window.innerHeight);
                    await new Promise((r) => setTimeout(r, 500));
                }
                window.scrollTo(0, 0);
            });
            await new Promise((r) => setTimeout(r, 2000));

            // Coba baca og:image sampai 5 kali (JS mungkin belum selesai)
            for (let coba = 0; coba < 5 && !urlGambar; coba++) {
                urlGambar = await page.evaluate(() => {
                    const meta = (n) => {
                        const e = document.querySelector(`meta[property="${n}"], meta[name="${n}"]`);
                        return e ? e.getAttribute("content") : null;
                    };
                    let u = meta("og:image") || meta("og:image:secure_url") || meta("twitter:image");

                    if (!u) {
                        for (const sel of ["article img", ".entry-content img", ".post-content img", "main img", "figure img", ".content img", "img.wp-post-image"]) {
                            for (const im of document.querySelectorAll(sel)) {
                                const r = im.getBoundingClientRect();
                                const s = im.getAttribute("src") || im.getAttribute("data-src") || im.getAttribute("data-lazy-src") || "";
                                if (s && r.width > 250 && r.height > 130) { u = s; break; }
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
                            if (l > besar && s && r.width > 250 && !/logo|icon|avatar/i.test(s)) { besar = l; u = s; }
                        }
                    }
                    if (!u) return null;
                    try { return new URL(u, location.href).href; } catch (e) { return null; }
                });
                if (!urlGambar) await new Promise((r) => setTimeout(r, 1500));
            }
        } catch (e) { /* tanpa gambar */ }
        finally { try { await page.close(); } catch (e) {} }

        if (!urlGambar || /\.svg($|\?)/i.test(urlGambar)) {
            gagal++;
            console.log(`  ${nomor} ❌ tanpa gambar  ${b.judul.slice(0, 50)}`);
        } else {
            const namaBaru = `mplx-${nomor}.jpg`;
            const tujuan = path.join(KELUAR, namaBaru);
            const ukuran = await unduh(urlGambar, tujuan);

            if (ukuran > 8000) {
                ok++;
                console.log(`  ${nomor} ✅ ${namaBaru} (${ukuran}) ${b.judul.slice(0, 42)}`);
                hasil.push({ judul: b.judul, status: "ok", gambarBaru: namaBaru, urlGambar, sumber: b.sumber, sumberUrl: b.url });
            } else {
                try { fs.unlinkSync(tujuan); } catch (e) {}
                gagal++;
                console.log(`  ${nomor} ❌ kecil (${ukuran})  ${b.judul.slice(0, 42)}`);
            }
        }

        if ((ok + gagal) % 8 === 0) fs.writeFileSync(HASIL, JSON.stringify(hasil, null, 2), "utf8");
        await new Promise((r) => setTimeout(r, 500));
    }

    await browser.close();
    fs.writeFileSync(HASIL, JSON.stringify(hasil, null, 2), "utf8");

    const totalOk = hasil.filter((x) => x.status === "ok").length;
    console.log(`\n  putaran ini: berhasil ${ok} | gagal ${gagal}`);
    console.log(`  TOTAL gambar siap: ${totalOk} dari ${bahan.length}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
