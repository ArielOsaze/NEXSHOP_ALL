/*
  UJI SUMBER BAHAN BERITA (WordPress REST API)
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "tambah 100 berita lagi ... banyakin mpl id"

  KENAPA SKRIP INI ADA
    Bahan mentah harus datang dari sumber yang bisa dibaca mesin dan
    mengizinkan pengambilan data (REST API terbuka). Portal besar
    (Detik, Kompas, Tribun) memblokir bot -- sudah dibuktikan di sesi
    sebelumnya, jadi tidak dicoba lagi.

  YANG DIUJI
    Untuk setiap domain: apakah /wp-json/wp/v2/posts menjawab, berapa
    artikel yang bisa diambil, dan apakah gambar fiturnya ikut tersedia.

  PEMAKAIAN (di server)
    node editorial/uji-sumber-bahan.js
*/

const https = require("https");

const SUMBER = [
    // Esports & MPL (prioritas pemilik toko)
    { nama: "One Esports ID", host: "www.oneesports.id", kategori: "Esports" },
    { nama: "Kincir", host: "kincir.com", kategori: "Esports" },
    { nama: "Gamebrott", host: "gamebrott.com", kategori: "Gaming" },
    { nama: "Hybrid", host: "hybrid.co.id", kategori: "Gaming" },
    { nama: "Revival TV", host: "revivaltv.id", kategori: "Esports" },
    { nama: "Esportsnesia", host: "esportsnesia.com", kategori: "Esports" },
    { nama: "Duniaku", host: "duniaku.com", kategori: "Gaming" },
    { nama: "IGN Indonesia", host: "id.ign.com", kategori: "Gaming" },
    { nama: "Gamerwk", host: "gamerwk.com", kategori: "Gaming" },
    { nama: "KotakGame", host: "kotakgame.com", kategori: "Gaming" },
    { nama: "GGWP.ID", host: "ggwp.id", kategori: "Esports" },
    { nama: "Ligagame", host: "ligagame.com", kategori: "Esports" },
    // Teknologi
    { nama: "Uzone", host: "uzone.id", kategori: "Teknologi" },
    { nama: "Selular", host: "selular.id", kategori: "Teknologi" },
    { nama: "Gizmologi", host: "gizmologi.id", kategori: "Teknologi" },
    { nama: "Jagat Review", host: "jagatreview.com", kategori: "Teknologi" },
    { nama: "Tek.id", host: "www.tek.id", kategori: "Teknologi" },
    { nama: "Teknologi.id", host: "teknologi.id", kategori: "Teknologi" },
    { nama: "DailySocial", host: "dailysocial.id", kategori: "Teknologi" },
    { nama: "Makemac", host: "makemac.grid.id", kategori: "Teknologi" },
    { nama: "Nextren", host: "nextren.grid.id", kategori: "Teknologi" },
    { nama: "Telset", host: "telset.id", kategori: "Teknologi" },
    // Olahraga & lainnya
    { nama: "Bolasport", host: "www.bolasport.com", kategori: "Olahraga" },
    { nama: "Skor.id", host: "www.skor.id", kategori: "Olahraga" },
    { nama: "Sportstars", host: "sportstars.id", kategori: "Olahraga" },
    { nama: "Katadata", host: "katadata.co.id", kategori: "Ekonomi" },
    { nama: "Kompas Tekno", host: "tekno.kompas.com", kategori: "Teknologi" },
    { nama: "Hitekno", host: "www.hitekno.com", kategori: "Teknologi" },
    { nama: "Suara.com Tekno", host: "www.suara.com", kategori: "Teknologi" },
    { nama: "Antara News", host: "www.antaranews.com", kategori: "Nasional" }
];

function ambil(url, timeout = 20000) {
    return new Promise((s, g) => {
        const req = https.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
                Accept: "application/json"
            },
            timeout
        }, (r) => {
            if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) {
                r.resume();
                const next = r.headers.location.startsWith("http") ? r.headers.location : new URL(r.headers.location, url).href;
                return ambil(next, timeout).then(s).catch(g);
            }
            let d = "";
            r.setEncoding("utf8");
            r.on("data", (c) => { d += c; });
            r.on("end", () => s({ status: r.statusCode, isi: d }));
        });
        req.on("error", g);
        req.on("timeout", () => { req.destroy(); g(new Error("timeout")); });
    });
}

(async () => {
    console.log("\n  ═══ UJI SUMBER BAHAN (REST API WordPress) ═══\n");
    const lolos = [];

    for (const s of SUMBER) {
        const url = `https://${s.host}/wp-json/wp/v2/posts?per_page=3&_fields=id,slug,link,title,date,jetpack_featured_media_url`;
        let hasil = "gagal";
        let jumlah = 0;
        let gambar = false;
        try {
            const r = await ambil(url);
            if (r.status === 200) {
                const j = JSON.parse(r.isi);
                if (Array.isArray(j) && j.length) {
                    jumlah = j.length;
                    gambar = j.some((x) => x.jetpack_featured_media_url);
                    hasil = "OK";
                    lolos.push({ ...s, contoh: j[0].link });
                } else {
                    hasil = "kosong";
                }
            } else {
                hasil = "HTTP " + r.status;
            }
        } catch (e) {
            hasil = e.message === "timeout" ? "timeout" : "gagal";
        }
        console.log(`    ${s.nama.padEnd(18)} ${String(s.host).padEnd(22)} ${hasil.padEnd(12)} gambar-fit: ${gambar ? "ada" : "-"}`);
    }

    console.log(`\n  sumber yang bisa dipakai: ${lolos.length} dari ${SUMBER.length}\n`);
    console.log("  contoh tautan terbaru tiap sumber yang lolos:");
    lolos.forEach((s) => console.log(`    ${s.nama.padEnd(18)} ${s.contoh}`));
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
