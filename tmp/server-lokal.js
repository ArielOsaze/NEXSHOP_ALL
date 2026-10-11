/*
  SERVER LOKAL SEDERHANA UNTUK MENGUJI HALAMAN PORTAL
  ═══════════════════════════════════════════════════════════════════════

  KENAPA PERLU:
    portal-reseller.html memuat CSS dengan jalur ABSOLUT:
        /portal-reseller-ui.css
        /portal-reseller-auth.css
        dan seterusnya (14 berkas)
    Jalur absolut tidak bisa dibuka lewat "file://", sehingga pengujian
    lokal tadi memuat halaman TANPA CSS sama sekali -- semua teks jadi
    hitam di latar tembus pandang, dan alat ukur melaporkan 129 kegagalan
    kontras yang sebenarnya TIDAK ADA.

  Cara mengatasi: menyajikan folder nexshop-frontend lewat server HTTP
  lokal, supaya jalur absolut bekerja persis seperti di produksi.
*/

const http = require("http");
const fs = require("fs");
const path = require("path");

const AKAR = path.join(process.cwd(), "nexshop-frontend");
const PORT = 8899;

const JENIS = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf"
};

const server = http.createServer((req, res) => {
    let jalur = decodeURIComponent(req.url.split("?")[0]);
    if (jalur === "/") jalur = "/portal-reseller.html";

    const berkas = path.join(AKAR, jalur);

    // Jangan biarkan keluar dari folder akar
    if (!berkas.startsWith(AKAR)) {
        res.writeHead(403);
        return res.end("terlarang");
    }

    fs.readFile(berkas, (err, isi) => {
        if (err) {
            // Coba tambahkan .html
            const cadangan = berkas + ".html";
            return fs.readFile(cadangan, (err2, isi2) => {
                if (err2) { res.writeHead(404); return res.end("tidak ada"); }
                res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
                res.end(isi2);
            });
        }
        const jenis = JENIS[path.extname(berkas).toLowerCase()] || "application/octet-stream";
        res.writeHead(200, { "Content-Type": jenis });
        res.end(isi);
    });
});

server.listen(PORT, () => {
    console.log(`  ✅ server lokal jalan di http://localhost:${PORT}`);
    console.log(`     akar: ${AKAR}`);
    console.log(`     halaman: http://localhost:${PORT}/portal-reseller.html`);
});
