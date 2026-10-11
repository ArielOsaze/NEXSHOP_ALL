/*
  PERBAIKI 2 FOTO TERAKHIR
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"

  SISA 2 FOTO YANG MASIH MELENCONG:
    [518] "IHSG Ditutup Naik 1,04%, Ada Crossing Jumbo di Saham VICI"
          -> foto CHICAGO Stock Exchange (bursa Amerika, bukan Indonesia)
    [834] "Menteri Keamanan Dalam Negeri AS Bela ICE Usai Tembaki Mobil"
          -> foto gedung pemerintah TOKYO (Jepang, bukan Amerika)

  CARA MEMPERBAIKI:
    [518] IHSG = indeks saham INDONESIA -> cari "Jakarta" / "Indonesia"
          bursa saham. Nama berkas harus memuat Jakarta/Indonesia.
    [834] Berita tentang ICE (Imigrasi & Bea Cukai AS) -> cari foto
          ICE / imigrasi Amerika. Nama berkas harus memuat ICE/immigration.

  PEMAKAIAN
    node tmp/perbaiki-dua.js
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

const KELUAR = path.resolve(__dirname, "..", "nexshop-frontend", "images");

// Kata kunci + kata WAJIB ada di nama berkas (supaya tidak melenceng lagi)
const RENCANA = [
    {
        id: 518,
        topik: "IHSG Ditutup Naik 1,04%, Ada Crossing Jumbo di Saham VICI",
        kunci: "Jakarta Indonesia stock exchange building",
        wajib: /jakarta|indonesia|idx|bei/i,
        sumber: "Wikimedia Commons (bursa saham Indonesia)"
    },
    {
        id: 834,
        topik: "Menteri Keamanan Dalam Negeri AS Bela ICE Usai Tembaki Mobil",
        kunci: "US Immigration and Customs Enforcement ICE",
        wajib: /ice|immigration|homeland|border|enforcement/i,
        sumber: "Wikimedia Commons (ICE Amerika Serikat)"
    }
];

function unduh(url, tujuan) {
    return new Promise((selesai) => {
        const mod = url.startsWith("https") ? https : http;
        const req = mod.get(url, {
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
        });
        req.on("error", () => selesai(-1));
        req.on("timeout", () => { req.destroy(); selesai(-1); });
    });
}

async function cari(kunci) {
    const q = encodeURIComponent(kunci);
    const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search` +
        `&gsrsearch=${q}&gsrnamespace=6&gsrlimit=20&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=1280`;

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
        if (/logo|icon|map|peta|diagram|chart|svg|flag|coat_of_arms|seal|symbol/i.test(nama)) continue;

        const m = info.extmetadata || {};
        hasil.push({
            nama,
            url: info.thumburl || info.url,
            lebar: info.width,
            pemilik: m.Artist ? String(m.Artist.value).replace(/<[^>]+>/g, "").slice(0, 60) : "",
            lisensi: m.LicenseShortName ? m.LicenseShortName.value : "CC"
        });
    }
    return hasil;
}

(async () => {
    console.log(`\n  ═══ PERBAIKI 2 FOTO TERAKHIR ═══\n`);

    const hasil = [];

    for (const r of RENCANA) {
        console.log(`  [${r.id}] ${r.topik.slice(0, 56)}`);
        console.log(`      kunci: ${r.kunci}`);

        let kandidat = [];
        try { kandidat = await cari(r.kunci); } catch (e) {
            console.log(`      ❌ pencarian gagal: ${e.message.slice(0, 40)}\n`);
            continue;
        }

        // HANYA terima kalau nama berkas memuat kata WAJIB
        const cocok = kandidat.filter((k) => r.wajib.test(k.nama));
        console.log(`      kandidat: ${kandidat.length}, cocok kriteria: ${cocok.length}`);

        if (!cocok.length) {
            console.log(`      ❌ tidak ada yang memenuhi kriteria\n`);
            continue;
        }

        const namaBaru = `berita-${r.id}.jpg`;
        const tujuan = path.join(KELUAR, namaBaru);
        let berhasil = null;

        for (const k of cocok.slice(0, 3)) {
            const ukuran = await unduh(k.url, tujuan);
            if (ukuran > 30000) { berhasil = { ...k, ukuran }; break; }
            try { fs.unlinkSync(tujuan); } catch (e) {}
            await new Promise((x) => setTimeout(x, 700));
        }

        if (berhasil) {
            console.log(`      ✅ ${namaBaru} (${berhasil.ukuran} byte)`);
            console.log(`         ${berhasil.nama.slice(0, 68)}`);
            console.log(`         ${berhasil.pemilik.slice(0, 46)} | ${berhasil.lisensi}\n`);
            hasil.push({
                id: r.id, judul: r.topik, status: "ok", gambarBaru: namaBaru,
                sumber: r.sumber,
                sumberUrl: "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(berhasil.nama)
            });
        } else {
            console.log(`      ❌ gagal unduh\n`);
        }
        await new Promise((x) => setTimeout(x, 900));
    }

    fs.writeFileSync(path.resolve(__dirname, "hasil-dua.json"), JSON.stringify(hasil, null, 2), "utf8");
    console.log(`  berhasil: ${hasil.length} dari ${RENCANA.length}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
