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

    const berkas = berkasUntuk(req.url);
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
