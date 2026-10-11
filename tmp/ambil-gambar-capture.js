/*
  AMBIL GAMBAR FITUR UNTUK 23 BERITA YANG MEMAKAI CAPTURE WEB
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "masih banyak web yg pake thumbnail foto yg ga nyambung dan kebanyakan
     pake capture web yg bkin aneh itu"

  KENAPA CAPTURE WEB JELEK:
    Capture web = tangkapan layar SELURUH HALAMAN situs. Yang ikut tertangkap:
    menu navigasi, header, popup langganan, iklan, footer. Di kartu berita
    yang kecil, semua itu jadi garis-garis warna tak jelas -- terlihat
    seperti gambar rusak.

  SOLUSI: ambil GAMBAR FITUR artikel (og:image)
    - Dipilih penulis artikel untuk mewakili beritanya -> PASTI berkaitan
    - Bersih: tidak ada menu/popup/iklan/antarmuka
    - Ukuran besar (biasanya 1200x675, pas untuk kartu 16:9)

  Daftar 23 berita + URL sumbernya dibaca dari tmp/capture-web.json
  (diambil dari server karena butuh akses basis data).

  PEMAKAIAN
    node tmp/ambil-gambar-capture.js
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const SUMBER = path.resolve(__dirname, "capture-web.json");
const KELUAR = path.resolve(__dirname, "..", "nexshop-frontend", "images");
const HASIL = path.resolve(__dirname, "hasil-gambar-capture.json");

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
    const daftar = JSON.parse(fs.readFileSync(SUMBER, "utf8"));
    console.log(`\n  ═══ AMBIL GAMBAR FITUR (${daftar.length} berita) ═══\n`);

    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--hide-scrollbars", "--disable-dev-shm-usage"]
    });

    const hasil = [];

    for (const b of daftar) {
        console.log(`  [${b.id}] ${b.judul.slice(0, 56)}`);
        console.log(`      capture lama : ${b.gambarLama}`);
        console.log(`      sumber       : ${String(b.sumberUrl).slice(0, 68)}`);

        let urlGambar = null;
        const page = await browser.newPage();
        try {
            await page.setViewport({ width: 1280, height: 800 });
            await page.goto(b.sumberUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
            await new Promise((r) => setTimeout(r, 2500));

            urlGambar = await page.evaluate(() => {
                const meta = (n) => {
                    const el = document.querySelector(`meta[property="${n}"], meta[name="${n}"]`);
                    return el ? el.getAttribute("content") : null;
                };
                let u = meta("og:image") || meta("og:image:secure_url") || meta("twitter:image");

                if (!u) {
                    for (const sel of ["article img", ".entry-content img", ".post-content img", ".detail__media img", "main img", ".content img"]) {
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
            console.log(`      ❌ ${e.message.slice(0, 52)}`);
        } finally {
            try { await page.close(); } catch (e) {}
        }

        if (!urlGambar || /\.svg($|\?)/i.test(urlGambar)) {
            console.log(`      ❌ tidak ada gambar fitur\n`);
            hasil.push({ id: b.id, judul: b.judul, status: "tanpa-gambar", gambarLama: b.gambarLama, sumber: b.sumber });
            continue;
        }

        const namaBaru = `berita-${b.id}.jpg`;
        const tujuan = path.join(KELUAR, namaBaru);
        const ukuran = await unduh(urlGambar, tujuan);

        if (ukuran > 8000) {
            console.log(`      ✅ ${namaBaru}  (${ukuran} byte)`);
            console.log(`         ${urlGambar.slice(0, 74)}\n`);
            hasil.push({
                id: b.id, judul: b.judul, status: "ok",
                gambarLama: b.gambarLama, gambarBaru: namaBaru,
                urlGambar, sumber: b.sumber, sumberUrl: b.sumberUrl
            });
        } else {
            try { fs.unlinkSync(tujuan); } catch (e) {}
            console.log(`      ❌ gambar terlalu kecil (${ukuran})\n`);
            hasil.push({ id: b.id, judul: b.judul, status: "gagal-unduh", gambarLama: b.gambarLama, sumber: b.sumber });
        }

        await new Promise((r) => setTimeout(r, 400));
    }

    await browser.close();

    fs.writeFileSync(HASIL, JSON.stringify(hasil, null, 2), "utf8");

    const ok = hasil.filter((x) => x.status === "ok");
    const gagal = hasil.filter((x) => x.status !== "ok");

    console.log(`  ═══ RINGKASAN ═══`);
    console.log(`    berhasil : ${ok.length}`);
    console.log(`    gagal    : ${gagal.length}`);
    if (gagal.length) {
        console.log(`\n    yang gagal:`);
        gagal.forEach((x) => console.log(`      [${x.id}] ${x.status}  ${x.judul.slice(0, 50)}`));
    }
    console.log(`\n    💾 ${HASIL}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
