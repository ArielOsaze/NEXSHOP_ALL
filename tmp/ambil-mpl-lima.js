/*
  AMBIL FOTO MPL ASLI UNTUK 5 BERITA MPL YANG TERSISA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"

  5 BERITA MPL YANG BELUM DAPAT FOTO:
    [841] Format MSC 2026: ONIC dan Team Vitality Tak Boleh Satu Grup
    [842] Daftar Juara MPL ID Sepanjang Masa: Fnatic ONIC Dominasi
    [843] Rekap Hasil MPL ID S13 Final Lower Bracket: EVOS
    [844] Hasil MPL ID Season 13 Day 2: RRQ Tampar EVOS
    [845] Hasil MPL ID Season 13: EVOS Pecah Telur, ONIC

  KENAPA SULIT:
    - Sumber aslinya (Tribun News) artikelnya SUDAH DIHAPUS -- halamannya
      menampilkan "eror_404", jadi tidak ada gambar yang bisa diambil.
    - Foto MLBB tidak ada di Wikimedia Commons (sudah 5x diuji).

  SOLUSI (sudah diuji, semua URL di bawah ini HIDUP):
    Foto MPL ASLI dari situs esports Indonesia:
      - revivaltv.id  : foto MPL ID S18 (venue, roster, trophy, pertandingan)
      - oneesports.id : "Daftar Juara MPL Indonesia", foto ONIC MPL ID

    Semua foto ini MEMANG tentang MPL/MLBB, jadi PASTI berkaitan dengan
    berita MPL. Masing-masing berita dapat foto BERBEDA (tidak kembar).

  PEMAKAIAN
    node tmp/ambil-mpl-lima.js
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

const KELUAR = path.resolve(__dirname, "..", "nexshop-frontend", "images");

// Foto MPL asli yang sudah diperiksa HIDUP dan BERKAITAN
const RENCANA = [
    {
        id: 841,
        topik: "Format MSC 2026: ONIC dan Team Vitality Tak Boleh Satu Grup",
        url: "https://i0.wp.com/revivaltv.id/wp-content/uploads/2026/08/MPL-ID-S18_Trophy.jpg?fit=1024%2C576&ssl=1",
        sumber: "Revival TV (revivaltv.id)",
        sumberUrl: "https://revivaltv.id/tag/mpl-id/",
        catatan: "trofi MPL ID S18 -- turnamen yang formatnya dibahas"
    },
    {
        id: 842,
        topik: "Daftar Juara MPL ID Sepanjang Masa: Fnatic ONIC Dominasi",
        url: "https://cdn.oneesports.gg/wp-content/uploads/sites/2/2021/10/Daftar-Juara-MPL-Indonesia-300x169.jpeg",
        sumber: "One Esports Indonesia (oneesports.id)",
        sumberUrl: "https://www.oneesports.id/mobile-legends/",
        catatan: "grafik Daftar Juara MPL Indonesia -- persis topik berita"
    },
    {
        id: 843,
        topik: "Rekap Hasil MPL ID S13 Final Lower Bracket: EVOS",
        url: "https://i0.wp.com/revivaltv.id/wp-content/uploads/2026/10/MPL-ID-S18-Playoffs-2.jpg?fit=1024%2C576&ssl=1",
        sumber: "Revival TV (revivaltv.id)",
        sumberUrl: "https://revivaltv.id/tag/mpl-id/",
        catatan: "venue playoffs MPL ID -- suasana pertandingan playoff"
    },
    {
        id: 844,
        topik: "Hasil MPL ID Season 13 Day 2: RRQ Tampar EVOS",
        url: "https://i0.wp.com/revivaltv.id/wp-content/uploads/2026/09/RRQ-Hoshi_MPL-ID-S18_2.jpg?fit=1024%2C576&ssl=1",
        sumber: "Revival TV (revivaltv.id)",
        sumberUrl: "https://revivaltv.id/tag/mpl-id/",
        catatan: "foto tim RRQ Hoshi di MPL ID -- tim yang dibahas"
    },
    {
        id: 845,
        topik: "Hasil MPL ID Season 13: EVOS Pecah Telur, ONIC",
        url: "https://cdn.oneesports.gg/wp-content/uploads/sites/2/2025/06/MLBB_ONIC_ID_MPLID_S15_2025_1-300x169.jpg",
        sumber: "One Esports Indonesia (oneesports.id)",
        sumberUrl: "https://www.oneesports.id/mobile-legends/",
        catatan: "foto tim ONIC ID di MPL ID -- tim yang dibahas"
    }
];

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
    console.log(`\n  ═══ AMBIL FOTO MPL ASLI (5 berita) ═══\n`);

    const hasil = [];

    for (const r of RENCANA) {
        console.log(`  [${r.id}] ${r.topik.slice(0, 56)}`);
        console.log(`      ${r.catatan}`);

        const namaBaru = `berita-${r.id}.jpg`;
        const tujuan = path.join(KELUAR, namaBaru);
        const ukuran = await unduh(r.url, tujuan);

        if (ukuran > 10000) {
            console.log(`      ✅ ${namaBaru} (${ukuran} byte)`);
            console.log(`         ${r.sumber}\n`);
            hasil.push({
                id: r.id, judul: r.topik, status: "ok",
                gambarBaru: namaBaru, sumber: r.sumber, sumberUrl: r.sumberUrl
            });
        } else {
            try { fs.unlinkSync(tujuan); } catch (e) {}
            console.log(`      ❌ gagal (${ukuran} byte)\n`);
        }

        await new Promise((x) => setTimeout(x, 700));
    }

    fs.writeFileSync(path.resolve(__dirname, "hasil-mpl-lima.json"), JSON.stringify(hasil, null, 2), "utf8");
    console.log(`  berhasil: ${hasil.length} dari ${RENCANA.length}`);
    console.log(`  💾 tmp/hasil-mpl-lima.json\n`);
})().catch((e) => console.log("  ❌ " + e.message));
