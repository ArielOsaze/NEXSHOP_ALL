require("./gen-sitemap-pages");
"use strict";

/**
 * Build Vercel: menyalin nexshop-frontend/ menjadi public/.
 *
 * Berkas teks dinormalkan ke LF saat disalin. CSP dihitung dari bentuk yang
 * benar-benar disajikan, jadi normalisasi ini harus sama dengan aturan di
 * scripts/gen-vercel-csp.py (keduanya memakai LF).
 */

const fs = require("fs");
const path = require("path");

const AKAR = path.join(__dirname, "..");
const SUMBER = path.join(AKAR, "nexshop-frontend");
const TUJUAN = path.join(AKAR, "public");

const LEWATI = new Set([".DS_Store", "Thumbs.db"]);
const TEKS = new Set([".html", ".css", ".js", ".json", ".svg", ".txt", ".xml", ".webmanifest"]);

function salin() {
    fs.rmSync(TUJUAN, { recursive: true, force: true });
    fs.mkdirSync(TUJUAN, { recursive: true });
    fs.cpSync(SUMBER, TUJUAN, {
        recursive: true,
        filter: (src) => !LEWATI.has(path.basename(src)),
        transform: (isi, src) => {
            if (!TEKS.has(path.extname(src).toLowerCase())) return isi;
            return Buffer.from(isi.toString("utf8").split("\r\n").join("\n"), "utf8");
        },
    });
}

function hitung(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).reduce((total, entri) => {
        const penuh = path.join(dir, entri.name);
        return total + (entri.isDirectory() ? hitung(penuh) : 1);
    }, 0);
}

salin();
console.log(`public/ siap: ${hitung(TUJUAN)} berkas dari nexshop-frontend/`);
