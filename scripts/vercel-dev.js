"use strict";

/**
 * Harness lokal yang meniru perilaku Vercel:
 *   - public/ disajikan sebagai berkas statis (cleanUrls: /x -> /x.html)
 *   - /api/* diteruskan ke satu fungsi Express (api/index.js)
 *   - header keamanan + CSP diambil langsung dari vercel.json
 *
 * Tujuannya membuktikan bahwa hash CSP di vercel.json benar-benar cocok
 * dengan berkas yang akan disajikan, sebelum deploy.
 *
 *   node scripts/vercel-dev.js [port]
 */

const fs = require("fs");
const http = require("http");
const path = require("path");

const AKAR = path.join(__dirname, "..");
const PUBLIK = path.join(AKAR, "public");
const PORT = Number(process.argv[2] || process.env.PORT || 4010);

const konfigurasi = JSON.parse(fs.readFileSync(path.join(AKAR, "vercel.json"), "utf8"));
const headerGlobal = (konfigurasi.headers || []).find((h) => h.source === "/(.*)") || { headers: [] };
const csp = (headerGlobal.headers || []).find((h) => h.key === "Content-Security-Policy");

const TIPE = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".avif": "image/avif",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".txt": "text/plain; charset=utf-8",
    ".xml": "application/xml; charset=utf-8",
};

process.env.VERCEL = "1";

/**
 * Muat kredensial backend dari `nexshop-backend/.env`.
 *
 * `server.js` memanggil dotenv tanpa path, sehingga yang dibaca adalah `.env` di direktori kerja
 * (akar repo). Di mesin ini berkas itu tidak berisi kredensial, jadi setiap endpoint katalog
 * menjawab "Gagal memuat daftar game" walaupun kode dan datanya benar. Memuat berkas backend
 * secara eksplisit membuat preview lokal memakai kredensial yang sama dengan VPS.
 *
 * Nilai yang sudah ada di environment tidak ditimpa, supaya override dari shell tetap menang.
 */
function muatEnvBackend() {
    const berkas = path.join(AKAR, "nexshop-backend", ".env");
    if (!fs.existsSync(berkas)) return 0;

    let jumlah = 0;
    for (const baris of fs.readFileSync(berkas, "utf8").split(/\r?\n/)) {
        const cocok = baris.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
        if (!cocok || process.env[cocok[1]] !== undefined) continue;

        let nilai = cocok[2].trim();
        if (nilai.length >= 2 && ((nilai[0] === '"' && nilai.endsWith('"')) || (nilai[0] === "'" && nilai.endsWith("'")))) {
            nilai = nilai.slice(1, -1);
        }
        process.env[cocok[1]] = nilai;
        jumlah++;
    }
    return jumlah;
}

muatEnvBackend();

const app = require("../api/index.js");

function berkasUntuk(urlPath) {
    const bersih = decodeURIComponent(urlPath.split("?")[0]).replace(/^\/+/, "");
    const calon = [
        path.join(PUBLIK, bersih),
        path.join(PUBLIK, `${bersih}.html`),
        path.join(PUBLIK, bersih, "index.html"),
    ];
    for (const jalur of calon) {
        if (!jalur.startsWith(PUBLIK)) continue;
        try {
            if (fs.statSync(jalur).isFile()) return jalur;
        } catch {
            /* lanjut */
        }
    }
    return null;
}

const server = http.createServer((req, res) => {
    const urlPath = req.url.split("?")[0];

    if (urlPath === "/api" || urlPath.startsWith("/api/")) {
        return app(req, res);
    }

    // Samakan dengan rewrite vercel.json: umpan RSS dan sitemap dilayani
    // Express, bukan berkas statis.
    if (
        urlPath === "/berita/rss.xml" ||
        urlPath === "/berita/sitemap.xml" ||
        urlPath === "/berita/news-sitemap.xml" ||
        urlPath === "/sitemap.xml"
    ) {
        return app(req, res);
    }

    // Clean URL artikel: /berita/<slug> disajikan oleh berita-artikel.html,
    // skrip halaman membaca slug dari location.pathname.
    let jalurBerkas = req.url;
    if (urlPath === "/berita/indeks") {
        jalurBerkas = "/berita-indeks.html";
    } else if (/^\/berita\/kategori\/[^/]+$/.test(urlPath)) {
        jalurBerkas = "/berita.html";
    }
    const artikel = urlPath.match(/^\/berita\/([^/]+)$/);
    if (artikel && !["indeks", "kategori", "sitemap.xml", "rss.xml"].includes(artikel[1])) {
        jalurBerkas = "/berita-artikel.html";
    }

    const berkas = berkasUntuk(jalurBerkas);
    if (!berkas) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end("404");
    }
    const isi = fs.readFileSync(berkas);
    const tipe = TIPE[path.extname(berkas).toLowerCase()] || "application/octet-stream";
    const headers = {
        "Content-Type": tipe,
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "strict-origin-when-cross-origin",
    };
    if (csp) headers["Content-Security-Policy"] = csp.value;
    res.writeHead(200, headers);
    return res.end(isi);
});

server.listen(PORT, () => {
    console.log(`harness Vercel lokal: http://localhost:${PORT} (public/ + api/index.js)`);
});
