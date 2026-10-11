/*
  JEMBATAN API UNTUK UJI LOKAL
  ═══════════════════════════════════════════════════════════════════════

  KENAPA ADA INI
    Halaman berita yang diuji dari server lokal (127.0.0.1:8899) memanggil
    API ke http://localhost:3000/api. Di komputer pengembang tidak ada
    backend yang jalan di situ, dan kalau pun dialihkan langsung ke
    nexshop.cloud, browser memblokirnya karena CORS.

    Jembatan ini meneruskan permintaan /api/* ke produksi dan menambahkan
    header CORS supaya browser lokal mengizinkannya.

  PEMAKAIAN
    node tmp/jembatan-api.js
    (biarkan jalan; uji halaman dari terminal lain)
*/

const http = require("http");
const https = require("https");

const PORT = 3000;
const TUJUAN = "https://nexshop.cloud";

const server = http.createServer((req, res) => {
    // Header CORS supaya halaman lokal boleh memanggil
    const cors = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type,Authorization"
    };

    if (req.method === "OPTIONS") {
        res.writeHead(204, cors);
        return res.end();
    }

    const opsi = {
        hostname: "nexshop.cloud",
        port: 443,
        path: req.url,
        method: req.method,
        headers: {
            ...req.headers,
            host: "nexshop.cloud",
            // Minta isi TIDAK dikompres supaya jembatan tidak perlu
            // menyentuh header content-encoding (kalau header dihapus
            // tanpa membuka kompresinya, isi jadi rusak).
            "accept-encoding": "identity"
        }
    };

    const hulu = https.request(opsi, (r) => {
        const kepala = { ...r.headers, ...cors };
        res.writeHead(r.statusCode, kepala);
        r.pipe(res);
    });

    hulu.on("error", (e) => {
        res.writeHead(502, cors);
        res.end(JSON.stringify({ success: false, message: "Jembatan gagal: " + e.message }));
    });

    req.pipe(hulu);
});

server.listen(PORT, "127.0.0.1", () => {
    console.log(`  🌉 Jembatan API jalan di http://localhost:${PORT}/api -> ${TUJUAN}`);
});
