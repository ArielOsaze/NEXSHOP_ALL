/*
  PERBAIKI 5 FOTO YANG MASIH SALAH / KOSONG
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"
    "masih banyak web yg pake thumbnail foto yg ga nyambung"

  MASALAH:
    1. [518] IHSG -> dapat "Hutan Kota GBK" (TAMAN, bukan bursa saham)
       Sudah diperiksa dengan melihat gambarnya: bukan gedung bursa.
    2. [834] Berita DHS -> dapat "anjing pelacak" (bukan gedung/pejabat)
    3. [519] Kaspersky -> tidak ada hasil
    4-6. [841][842][843][844][845] MPL ID -> tidak ada hasil MLBB

  PENDEKATAN BARU untuk MPL (5 berita):
    Foto MLBB tidak ada di Wikimedia. Yang ADA dan BERKAITAN adalah
    TANGKAPAN HALAMAN SUMBER berita itu (Tribun News tag MPL).
    Tribun memblokir og:image, TAPI halamannya sendiri bisa dibuka --
    jadi kita tangkap GAMBAR DI DALAM ARTIKELNYA (bukan seluruh halaman).

  PENDEKATAN BARU untuk saham (3 berita):
    Pakai nama berkas yang SPESIFIK: "Bursa Efek Indonesia", "IDX",
    "Jakarta Stock Exchange" -- bukan kata umum "stock market".

  PEMAKAIAN
    node tmp/perbaiki-5.js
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
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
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

// ── BERITA MPL: tangkap GAMBAR DI DALAM ARTIKEL Tribun ────────────────
const MPL = [
    { id: 841, url: "https://www.tribunnews.com/e-sport/7850923/format-msc-2026-onic-dan-team-vitality-tak-boleh-satu-grup", topik: "Format MSC 2026: ONIC dan Team Vitality" },
    { id: 842, url: "https://www.tribunnews.com/e-sport/2024/06/09/daftar-juara-mpl-id-sepanjang-masa-fnatic-onic-dominasi", topik: "Daftar Juara MPL ID Sepanjang Masa" },
    { id: 843, url: "https://www.tribunnews.com/e-sport/2024/06/08/rekap-hasil-mpl-id-s13-final-lower-bracket", topik: "Rekap Hasil MPL ID S13 Final Lower Bracket" },
    { id: 844, url: "https://www.tribunnews.com/e-sport/2024/03/24/hasil-mpl-id-season-13-day-2", topik: "Hasil MPL ID Season 13 Day 2" },
    { id: 845, url: "https://www.tribunnews.com/e-sport/2024/03/23/hasil-mpl-id-season-13-evos-pecah-telur", topik: "Hasil MPL ID Season 13: EVOS Pecah Telur" }
];

// ── BERITA SAHAM: nama berkas SPESIFIK (bukan kata umum) ──────────────
const SAHAM = [
    { id: 518, kunci: "Bursa Efek Indonesia building", topik: "IHSG Ditutup Naik 1,04%", sumber: "Wikimedia Commons (Bursa Efek Indonesia)" },
    { id: 519, kunci: "Kaspersky Lab office", topik: "Kaspersky Blokir 31 Ribu Email Phishing", sumber: "Wikimedia Commons (Kaspersky)" }
];

async function cariFotoWikimedia(kunci) {
    const q = encodeURIComponent(kunci);
    const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search` +
        `&gsrsearch=${q}&gsrnamespace=6&gsrlimit=14&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=1280`;

    const raw = await new Promise((selesai, gagal) => {
        https.get(url, { headers: { "User-Agent": "NexShopNews/1.0 (https://nexshop.cloud)" }, timeout: 25000 }, (res) => {
            let d = "";
            res.setEncoding("utf8");
            res.on("data", (c) => { d += c; });
            res.on("end", () => selesai(d));
        }).on("error", gagal);
    });

    const j = JSON.parse(raw);
    const hal = j.query && j.query.pages ? Object.values(j.query.pages) : [];
    const hasil = [];

    for (const h of hal) {
        const info = h.imageinfo && h.imageinfo[0];
        if (!info) continue;
        const nama = String(h.title || "");
        if (!/\.(jpg|jpeg|png)$/i.test(nama)) continue;
        if (info.width < 900) continue;
        if (/logo|icon|map|peta|diagram|chart|svg|flag|coat_of_arms|seal|symbol|hutan|park|taman|dog|canine/i.test(nama)) continue;

        const m = info.extmetadata || {};
        hasil.push({
            nama: nama.replace(/^File:/, ""),
            url: info.thumburl || info.url,
            pemilik: m.Artist ? String(m.Artist.value).replace(/<[^>]+>/g, "").slice(0, 60) : "",
            lisensi: m.LicenseShortName ? m.LicenseShortName.value : "CC"
        });
    }
    return hasil;
}

(async () => {
    console.log(`\n  ═══ PERBAIKI FOTO YANG MASIH SALAH ═══\n`);

    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--hide-scrollbars", "--disable-dev-shm-usage"]
    });

    const hasil = [];

    // ── 1. MPL: ambil gambar DI DALAM artikel Tribun ───────────────────
    console.log(`  ── BERITA MPL (gambar di dalam artikel Tribun) ──\n`);

    for (const m of MPL) {
        console.log(`  [${m.id}] ${m.topik.slice(0, 52)}`);
        let urlGambar = null;
        const page = await browser.newPage();
        try {
            await page.setViewport({ width: 1280, height: 800 });
            await page.goto(m.url, { waitUntil: "domcontentloaded", timeout: 45000 });
            await new Promise((r) => setTimeout(r, 3000));

            urlGambar = await page.evaluate(() => {
                // Tribun memuat gambar di dalam konten artikel
                const selektor = [
                    ".side-article img", ".detail__media img", ".content img",
                    "article img", ".txt-article img", "main img", "figure img"
                ];
                for (const s of selektor) {
                    for (const im of document.querySelectorAll(s)) {
                        const r = im.getBoundingClientRect();
                        const u = im.getAttribute("src") || im.getAttribute("data-src") || "";
                        if (u && r.width > 250 && !/logo|icon|avatar|blank/i.test(u)) {
                            try { return new URL(u, location.href).href; } catch (e) {}
                        }
                    }
                }
                // Kalau tidak ada, cari gambar terbesar
                let besar = 0, terpilih = null;
                for (const im of document.querySelectorAll("img")) {
                    const r = im.getBoundingClientRect();
                    const l = r.width * r.height;
                    const u = im.getAttribute("src") || im.getAttribute("data-src") || "";
                    if (l > besar && u && r.width > 250 && !/logo|icon|avatar|blank|ads/i.test(u)) {
                        besar = l; terpilih = u;
                    }
                }
                if (!terpilih) return null;
                try { return new URL(terpilih, location.href).href; } catch (e) { return null; }
            });
        } catch (e) {
            console.log(`      ❌ ${e.message.slice(0, 48)}`);
        } finally {
            try { await page.close(); } catch (e) {}
        }

        if (!urlGambar) { console.log(`      ❌ tidak ada gambar\n`); continue; }

        const namaBaru = `berita-${m.id}.jpg`;
        const tujuan = path.join(KELUAR, namaBaru);
        const ukuran = await unduh(urlGambar, tujuan);

        if (ukuran > 15000) {
            console.log(`      ✅ ${namaBaru} (${ukuran} byte)`);
            console.log(`         ${urlGambar.slice(0, 72)}\n`);
            hasil.push({ id: m.id, judul: m.topik, status: "ok", gambarBaru: namaBaru, sumber: "Tribun News (e-sport)", sumberUrl: m.url });
        } else {
            try { fs.unlinkSync(tujuan); } catch (e) {}
            console.log(`      ❌ terlalu kecil (${ukuran})\n`);
        }
        await new Promise((r) => setTimeout(r, 600));
    }

    await browser.close();

    // ── 2. SAHAM: cari dengan nama berkas spesifik ─────────────────────
    console.log(`  ── BERITA SAHAM & LAINNYA (Wikimedia) ──\n`);

    for (const s of SAHAM) {
        console.log(`  [${s.id}] ${s.topik.slice(0, 52)}`);
        console.log(`      kunci: ${s.kunci}`);
        let kandidat = [];
        try { kandidat = await cariFotoWikimedia(s.kunci); } catch (e) {}

        if (!kandidat.length) { console.log(`      ❌ tidak ada hasil\n`); continue; }

        const namaBaru = `berita-${s.id}.jpg`;
        const tujuan = path.join(KELUAR, namaBaru);
        let berhasil = null;

        for (const k of kandidat.slice(0, 3)) {
            const ukuran = await unduh(k.url, tujuan);
            if (ukuran > 30000) { berhasil = { ...k, ukuran }; break; }
            try { fs.unlinkSync(tujuan); } catch (e) {}
            await new Promise((x) => setTimeout(x, 600));
        }

        if (berhasil) {
            console.log(`      ✅ ${namaBaru} (${berhasil.ukuran} byte)`);
            console.log(`         ${berhasil.nama.slice(0, 68)}`);
            console.log(`         ${berhasil.pemilik.slice(0, 44)} | ${berhasil.lisensi}\n`);
            hasil.push({
                id: s.id, judul: s.topik, status: "ok", gambarBaru: namaBaru,
                sumber: s.sumber,
                sumberUrl: "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(berhasil.nama)
            });
        } else {
            console.log(`      ❌ gagal unduh\n`);
        }
        await new Promise((x) => setTimeout(x, 800));
    }

    fs.writeFileSync(path.resolve(__dirname, "hasil-perbaiki.json"), JSON.stringify(hasil, null, 2), "utf8");
    console.log(`  berhasil: ${hasil.length} dari ${MPL.length + SAHAM.length}`);
    console.log(`  💾 tmp/hasil-perbaiki.json\n`);
})().catch((e) => console.log("  ❌ " + e.message));
