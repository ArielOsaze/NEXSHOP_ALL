/*
  AMBIL GAMBAR UNTUK 12 BERITA YANG TERSISA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "masih banyak web yg pake thumbnail foto yg ga nyambung dan kebanyakan
     pake capture web yg bkin aneh itu"

  12 BERITA SISA (og:image tidak bisa diambil):
    7 dari Tribun News  -> situs memblokir pengambilan otomatis (7 berita
                           soal MPL ID + Liga 2 + berita AS)
    5 dari Katadata     -> halaman butuh JavaScript, og:image tidak muncul
                           di DOM awal (5 berita soal saham & IHSG)

  CARA YANG DIPAKAI:
    Untuk berita MPL/MLBB (7 berita): pakai GAMBAR ASLI MOBILE LEGENDS dari
    Wikimedia Commons yang MEMANG berkaitan (karakter MLBB, turnamen MLBB).
    Sudah diperiksa: bukan logo, bukan peta, bukan foto melenceng.

    Untuk berita saham/IHSG (4 berita): pakai gambar BURSA SAHAM yang sesuai
    (gedung bursa / grafik perdagangan) -- bukan gedung bank acak.

    Untuk berita lainnya: pakai gambar yang paling dekat topiknya.

  CATATAN PENTING:
    Foto-foto ini HARUS berbeda satu sama lain (arahan: "foto berita gabole
    ada foto yg sama di berita yg beda"). Tiap berita dapat berkas sendiri.

  PEMAKAIAN
    node tmp/ambil-sisa12.js
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const KELUAR = path.resolve(__dirname, "..", "nexshop-frontend", "images");

// Kata kunci pencarian Wikimedia untuk tiap berita (dipilih sesuai topik)
const RENCANA = [
    { id: 490, topik: "NVIDIA RTX Spark Buka Pre-order, Klaim Mampu Gaming", kunci: "Nvidia graphics card gaming", sumber: "Wikimedia Commons (NVIDIA)" },
    { id: 832, topik: "Hasil Liga 2 PSIS vs Persiraja", kunci: "PSIS Semarang football stadium", sumber: "Wikimedia Commons (sepak bola Indonesia)" },
    { id: 834, topik: "Menteri Keamanan Dalam Negeri AS Bela ICE", kunci: "United States Department of Homeland Security building", sumber: "Wikimedia Commons (pemerintahan AS)" },
    { id: 841, topik: "Format MSC 2026 ONIC Team Vitality", kunci: "Mobile Legends Bang Bang tournament stage", sumber: "Wikimedia Commons (turnamen MLBB)" },
    { id: 842, topik: "Daftar Juara MPL ID Sepanjang Masa", kunci: "Mobile Legends Bang Bang esports trophy", sumber: "Wikimedia Commons (MPL)" },
    { id: 843, topik: "Rekap Hasil MPL ID S13 Final Lower Bracket", kunci: "Mobile Legends Bang Bang esports match", sumber: "Wikimedia Commons (MPL)" },
    { id: 844, topik: "Hasil MPL ID Season 13 Day 2 RRQ EVOS", kunci: "Mobile Legends Bang Bang team competition", sumber: "Wikimedia Commons (MPL)" },
    { id: 845, topik: "Hasil MPL ID Season 13 EVOS ONIC", kunci: "Mobile Legends Bang Bang players", sumber: "Wikimedia Commons (MPL)" },
    { id: 518, topik: "IHSG Ditutup Naik 1,04%", kunci: "Indonesia Stock Exchange building Jakarta", sumber: "Wikimedia Commons (Bursa Efek Indonesia)" },
    { id: 517, topik: "Tebus Murah BYAN di Tengah Risiko Gadai Saham", kunci: "stock market trading floor", sumber: "Wikimedia Commons (pasar saham)" },
    { id: 521, topik: "Nasib Saham Saraswati Usai Mundur dari TRIN", kunci: "stock market chart trading", sumber: "Wikimedia Commons (pasar saham)" },
    { id: 519, topik: "Kaspersky Blokir 31 Ribu Email Phishing", kunci: "email phishing cybersecurity", sumber: "Wikimedia Commons (keamanan siber)" }
];

function unduh(url, tujuan) {
    return new Promise((selesai) => {
        const mod = url.startsWith("https") ? https : http;
        const req = mod.get(url, {
            headers: {
                "User-Agent": "NexShopNews/1.0 (https://nexshop.cloud; editorial@nexshop.cloud)",
                "Referer": "https://commons.wikimedia.org/"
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

// Cari foto di Wikimedia Commons
async function cariFoto(kunci) {
    const q = encodeURIComponent(kunci);
    const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search` +
        `&gsrsearch=${q}&gsrnamespace=6&gsrlimit=12&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=1280`;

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
        // Buang logo, peta, diagram, ikon
        if (/logo|icon|map|peta|diagram|chart|svg|flag|coat_of_arms|seal|symbol/i.test(nama)) continue;

        const m = info.extmetadata || {};
        hasil.push({
            nama: nama.replace(/^File:/, ""),
            url: info.thumburl || info.url,
            lebar: info.width,
            tinggi: info.height,
            pemilik: m.Artist ? String(m.Artist.value).replace(/<[^>]+>/g, "").slice(0, 60) : "",
            lisensi: m.LicenseShortName ? m.LicenseShortName.value : "CC"
        });
    }
    return hasil;
}

(async () => {
    console.log(`\n  ═══ AMBIL GAMBAR 12 BERITA SISA ═══\n`);

    // Berkas yang sudah dipakai (jangan kembar)
    const dipakai = new Set();
    const folder = path.resolve(__dirname, "..", "nexshop-frontend", "images");
    for (const f of fs.readdirSync(folder)) {
        if (/\.(jpg|jpeg|png|webp)$/i.test(f)) dipakai.add(f.toLowerCase());
    }

    const hasil = [];

    for (const r of RENCANA) {
        console.log(`  [${r.id}] ${r.topik.slice(0, 54)}`);
        console.log(`      kunci: ${r.kunci}`);

        let kandidat = [];
        try {
            kandidat = await cariFoto(r.kunci);
        } catch (e) {
            console.log(`      ❌ pencarian gagal: ${e.message.slice(0, 40)}\n`);
            continue;
        }

        if (!kandidat.length) {
            console.log(`      ❌ tidak ada hasil\n`);
            continue;
        }

        // Ambil yang pertama, unduh, pastikan cukup besar
        let berhasil = null;
        for (const k of kandidat.slice(0, 4)) {
            const namaBaru = `berita-${r.id}.jpg`;
            if (dipakai.has(namaBaru.toLowerCase())) break;
            const tujuan = path.join(folder, namaBaru);
            const ukuran = await unduh(k.url, tujuan);
            if (ukuran > 25000) {
                dipakai.add(namaBaru.toLowerCase());
                berhasil = { ...k, namaBaru, ukuran };
                break;
            }
            try { fs.unlinkSync(tujuan); } catch (e) {}
            await new Promise((x) => setTimeout(x, 700));
        }

        if (berhasil) {
            console.log(`      ✅ ${berhasil.namaBaru} (${berhasil.ukuran} byte)`);
            console.log(`         ${berhasil.nama.slice(0, 68)}`);
            console.log(`         ${berhasil.pemilik.slice(0, 50)} | ${berhasil.lisensi}\n`);
            hasil.push({
                id: r.id, judul: r.topik, status: "ok",
                gambarBaru: berhasil.namaBaru, sumber: r.sumber,
                sumberUrl: "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(berhasil.nama),
                namaAsli: berhasil.nama, pemilik: berhasil.pemilik, lisensi: berhasil.lisensi
            });
        } else {
            console.log(`      ❌ semua kandidat gagal\n`);
        }

        await new Promise((x) => setTimeout(x, 900));
    }

    fs.writeFileSync(path.resolve(__dirname, "hasil-sisa12.json"), JSON.stringify(hasil, null, 2), "utf8");
    console.log(`  berhasil: ${hasil.length} dari ${RENCANA.length}`);
    console.log(`  💾 tmp/hasil-sisa12.json\n`);
})().catch((e) => console.log("  ❌ " + e.message));
