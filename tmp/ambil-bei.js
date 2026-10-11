/*
  AMBIL FOTO GEDUNG BURSA EFEK INDONESIA (BEI) UNTUK BERITA IHSG
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"

  MASALAH BERITA [518] "IHSG Ditutup Naik 1,04%":
    Percobaan 1: foto Hutan Kota GBK        -> taman, bukan bursa
    Percobaan 2: foto Chicago Stock Exchange -> bursa Amerika, bukan Indonesia
    Percobaan 3: foto ojol di depan gedung BEI -> fokusnya ojol, bukan bursa

  PENDEKATAN BARU:
    Ambil LANGSUNG dari KATEGORI Wikimedia "Indonesia Stock Exchange"
    (bukan pencarian teks, karena pencarian teks menemukan foto yang
    kebetulan mengandung kata "Jakarta" / "Indonesia").

    Nama berkas WAJIB memuat "stock exchange" atau "bursa" -- kalau tidak,
    foto itu bukan gedung bursa.

  PEMAKAIAN
    node tmp/ambil-bei.js
*/

const fs = require("fs");
const path = require("path");
const https = require("https");

const KELUAR = path.resolve(__dirname, "..", "nexshop-frontend", "images");

function unduh(url, tujuan) {
    return new Promise((selesai) => {
        https.get(url, {
            headers: { "User-Agent": "NexShopNews/1.0 (https://nexshop.cloud)", "Referer": "https://commons.wikimedia.org/" },
            timeout: 30000
        }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume(); return unduh(res.headers.location, tujuan).then(selesai);
            }
            if (res.statusCode !== 200) { res.resume(); return selesai(-1); }
            const p = fs.createWriteStream(tujuan);
            res.pipe(p);
            p.on("finish", () => { p.close(); selesai(fs.statSync(tujuan).size); });
        }).on("error", () => selesai(-1));
    });
}

async function isiKategori(namaKategori) {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json` +
        `&generator=categorymembers&gcmtitle=Category:${encodeURIComponent(namaKategori)}` +
        `&gcmtype=file&gcmlimit=50&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=1280`;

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
        const nama = String(h.title || "").replace(/^File:/, "");
        if (!/\.(jpg|jpeg|png)$/i.test(nama)) continue;
        if (info.width < 1000) continue;
        const m = info.extmetadata || {};
        hasil.push({
            nama,
            url: info.thumburl || info.url,
            pemilik: m.Artist ? String(m.Artist.value).replace(/<[^>]+>/g, "").slice(0, 60) : "",
            lisensi: m.LicenseShortName ? m.LicenseShortName.value : "CC"
        });
    }
    return hasil;
}

(async () => {
    console.log(`\n  ═══ AMBIL FOTO GEDUNG BEI ═══\n`);

    // Coba beberapa nama kategori
    const KATEGORI = [
        "Indonesia Stock Exchange",
        "Indonesia Stock Exchange building",
        "Jakarta Stock Exchange"
    ];

    let semua = [];
    for (const k of KATEGORI) {
        try {
            const h = await isiKategori(k);
            console.log(`  kategori "${k}": ${h.length} berkas`);
            semua = semua.concat(h);
        } catch (e) {
            console.log(`  kategori "${k}": ❌ ${e.message.slice(0, 40)}`);
        }
    }

    // Buang duplikat
    const unik = [];
    const namaSet = new Set();
    for (const x of semua) {
        if (namaSet.has(x.nama)) continue;
        namaSet.add(x.nama);
        unik.push(x);
    }

    console.log(`  total unik: ${unik.length}\n`);

    // HANYA terima yang namanya memuat kata gedung bursa
    const WAJIB = /stock exchange|bursa|idx|bei/i;
    const cocok = unik.filter((x) => WAJIB.test(x.nama));

    console.log(`  cocok kriteria ("stock exchange"/"bursa"/"BEI"): ${cocok.length}\n`);
    cocok.forEach((x) => console.log(`    ${x.nama.slice(0, 70)}`));

    if (!cocok.length) {
        console.log(`\n  ❌ tidak ada yang memenuhi kriteria\n`);
        return;
    }

    console.log("");
    const tujuan = path.join(KELUAR, "berita-518.jpg");

    for (const k of cocok.slice(0, 4)) {
        const ukuran = await unduh(k.url, tujuan);
        if (ukuran > 40000) {
            console.log(`  ✅ berita-518.jpg (${ukuran} byte)`);
            console.log(`     ${k.nama.slice(0, 70)}`);
            console.log(`     ${k.pemilik.slice(0, 50)} | ${k.lisensi}\n`);

            fs.writeFileSync(path.resolve(__dirname, "hasil-bei.json"), JSON.stringify([{
                id: 518,
                judul: "IHSG Ditutup Naik 1,04%, Ada Crossing Jumbo di Saham VICI",
                status: "ok",
                gambarBaru: "berita-518.jpg",
                sumber: "Wikimedia Commons (Bursa Efek Indonesia)",
                sumberUrl: "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(k.nama)
            }], null, 2), "utf8");

            console.log(`  💾 tmp/hasil-bei.json\n`);
            return;
        }
        console.log(`  ⚠  ${k.nama.slice(0, 50)} terlalu kecil (${ukuran}), coba berikutnya`);
        await new Promise((x) => setTimeout(x, 600));
    }

    console.log(`  ❌ semua gagal\n`);
})().catch((e) => console.log("  ❌ " + e.message));
