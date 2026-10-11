/*
  AMBIL GAMBAR FITUR UNTUK 66 BERITA YANG FOTONYA MELENCONG
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "masih banyak web yg pake thumbnail foto yg ga nyambung dan kebanyakan
     pake capture web yg bkin aneh itu"

  MASALAH (terbukti dengan pengukuran):
    66 berita memakai foto Wikimedia yang TIDAK NYAMBUNG dengan judulnya.
    Contoh nyata:
      [478] "IWIP Perluas Hilirisasi, Prabowo Luncurkan 11 Proyek"
            -> foto MOBIL LISTRIK DI MOSKOW
      [743] "Target Herdman, Indonesia 4 Besar Asia"
            -> foto JOHN HERDMAN (pelatih, bukan tim Indonesia)
      [370] "Promo Preorder iPhone 18 Pro Max di RI"
            -> foto calon mahasiswa di universitas George Mason
      [844] "Hasil MPL ID Season 13 Day 2"
            -> foto piala esports 2020 (bukan MPL ID S13)

  SEBAB:
    Pencocokan lama memakai KATA KUNCI PENCARIAN ke Wikimedia Commons.
    Kata umum seperti "preorder", "data center", "esports" menemukan foto
    yang mengandung kata itu KEBETULAN -- bukan foto yang membahas beritanya.

  SOLUSI (sudah terbukti pada 21 + 43 berita):
    Ambil GAMBAR FITUR artikel (og:image) dari URL sumber berita itu sendiri.
    Gambar itu dipilih penulis artikel untuk mewakili beritanya, jadi
    PASTI berkaitan, dan BERSIH (tanpa menu/popup/iklan).

  Daftar 66 berita + URL sumbernya dibaca dari tmp/foto-ganti.json.

  PEMAKAIAN
    node tmp/ambil-gambar-66.js
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const SUMBER = path.resolve(__dirname, "foto-ganti.json");
const KELUAR = path.resolve(__dirname, "..", "nexshop-frontend", "images");
const HASIL = path.resolve(__dirname, "hasil-gambar-66.json");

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
            const p = fs.createWriteStream(tujuan);
            res.pipe(p);
            p.on("finish", () => { p.close(); selesai(fs.statSync(tujuan).size); });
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
    let nomor = 0;

    for (const b of daftar) {
        nomor++;
        console.log(`  ${String(nomor).padStart(2)}. [${b.id}] ${b.judul.slice(0, 52)}`);

        if (!b.sumberUrl) {
            console.log(`      ⚠  tidak ada URL sumber\n`);
            hasil.push({ id: b.id, judul: b.judul, status: "tanpa-sumber", sumber: b.sumber });
            continue;
        }

        let urlGambar = null;
        const page = await browser.newPage();
        try {
            await page.setViewport({ width: 1280, height: 800 });
            await page.goto(b.sumberUrl, { waitUntil: "domcontentloaded", timeout: 40000 });
            await new Promise((r) => setTimeout(r, 2200));

            urlGambar = await page.evaluate(() => {
                const meta = (n) => {
                    const e = document.querySelector(`meta[property="${n}"], meta[name="${n}"]`);
                    return e ? e.getAttribute("content") : null;
                };
                let u = meta("og:image") || meta("og:image:secure_url") || meta("twitter:image");

                if (!u) {
                    for (const sel of ["article img", ".entry-content img", ".post-content img", ".detail__media img", ".content img", "main img"]) {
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
            console.log(`      ❌ tidak ada gambar fitur\n`);
            hasil.push({ id: b.id, judul: b.judul, status: "tanpa-gambar", sumber: b.sumber, sumberUrl: b.sumberUrl });
            continue;
        }

        const namaBaru = `berita-${b.id}.jpg`;
        const tujuan = path.join(KELUAR, namaBaru);
        const ukuran = await unduh(urlGambar, tujuan);

        if (ukuran > 8000) {
            console.log(`      ✅ ${namaBaru} (${ukuran} byte)`);
            console.log(`         ${urlGambar.slice(0, 72)}\n`);
            hasil.push({
                id: b.id, judul: b.judul, status: "ok",
                fotoLama: b.fotoLama, gambarBaru: namaBaru,
                urlGambar, sumber: b.sumber, sumberUrl: b.sumberUrl
            });
        } else {
            try { fs.unlinkSync(tujuan); } catch (e) {}
            console.log(`      ❌ terlalu kecil (${ukuran})\n`);
            hasil.push({ id: b.id, judul: b.judul, status: "gagal-unduh", sumber: b.sumber, sumberUrl: b.sumberUrl });
        }

        await new Promise((r) => setTimeout(r, 300));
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
        gagal.forEach((x) => console.log(`      [${x.id}] ${x.status}  ${x.judul.slice(0, 48)}`));
    }
    console.log(`\n    💾 ${HASIL}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
