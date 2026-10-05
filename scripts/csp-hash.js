/**
 * Generator hash CSP untuk blok <style> dan <script> inline.
 *
 * Nginx memasang CSP dengan daftar hash 'sha256-...'. Setiap kali blok
 * inline di HTML berubah, hash-nya berubah juga — dan kalau hash di CSP
 * tidak diperbarui, browser MEMBLOKIR blok itu. Gejalanya membingungkan:
 * halaman tampak normal tapi satu bagian gaya/perilaku diam-diam mati.
 *
 * Skrip ini menghitung hash yang benar untuk berkas HTML tertentu, lalu:
 *   --cek   : laporkan hash mana yang belum ada di nginx (default)
 *   --tulis : tambahkan hash yang hilang ke nginx-nexshop.conf
 *
 * Cara pakai:
 *   node scripts/csp-hash.js nexshop-frontend/portal-reseller.html --cek
 *   node scripts/csp-hash.js nexshop-frontend/portal-reseller.html --tulis
 */

"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const root = path.resolve(__dirname, "..");
const NGINX = path.join(root, "nginx-nexshop.conf");

function hitungHash(isi) {
    // Normalisasi CRLF -> LF: browser menghitung hash dari isi yang sudah
    // dinormalisasi baris barunya, jadi hash harus dihitung dari bentuk yang
    // sama persis. Tanpa ini, berkas yang di-checkout di Windows akan
    // menghasilkan hash yang berbeda dari yang dilihat browser.
    const normal = isi.replace(/\r\n/g, "\n");
    return `sha256-${crypto.createHash("sha256").update(normal, "utf8").digest("base64")}`;
}

function ambilBlokInline(html, tag) {
    const pola = new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)<\\/${tag}>`, "gi");
    const hasil = [];
    for (const m of html.matchAll(pola)) {
        const atribut = m[1] || "";
        const isi = m[2] || "";
        // Lewati blok yang punya src/href (berkas eksternal tidak di-hash)
        // dan blok data JSON-LD (bukan skrip yang dijalankan browser).
        if (/\bsrc\s*=/i.test(atribut) || /\bhref\s*=/i.test(atribut)) continue;
        if (/application\/ld\+json/i.test(atribut)) continue;
        if (!isi.trim()) continue;
        hasil.push({ isi, hash: hitungHash(isi) });
    }
    return hasil;
}

function main() {
    const args = process.argv.slice(2);
    const tulis = args.includes("--tulis");
    const berkas = args.filter((a) => !a.startsWith("--"));

    if (!berkas.length) {
        console.error("Pakai: node scripts/csp-hash.js <berkas.html> [--cek|--tulis]");
        process.exit(2);
    }

    let nginx = fs.readFileSync(NGINX, "utf8");
    const cspMatch = nginx.match(/add_header Content-Security-Policy "([^"]+)" always;/);
    if (!cspMatch) {
        console.error("Tidak menemukan CSP di nginx-nexshop.conf");
        process.exit(2);
    }
    const csp = cspMatch[1];

    let totalBlok = 0;
    const hilang = [];

    for (const rel of berkas) {
        const abs = path.isAbsolute(rel) ? rel : path.join(root, rel);
        if (!fs.existsSync(abs)) {
            console.error(`Berkas tidak ditemukan: ${rel}`);
            process.exit(2);
        }
        const html = fs.readFileSync(abs, "utf8");
        const blok = [
            ...ambilBlokInline(html, "style").map((b) => ({ ...b, jenis: "style" })),
            ...ambilBlokInline(html, "script").map((b) => ({ ...b, jenis: "script" }))
        ];
        totalBlok += blok.length;

        const belum = blok.filter((b) => !csp.includes(b.hash));
        console.log(`${rel}: ${blok.length} blok inline, ${belum.length} hash belum ada di CSP`);
        belum.forEach((b) => hilang.push({ ...b, berkas: rel }));
    }

    console.log("");
    if (!hilang.length) {
        console.log(`SEMUA HASH SUDAH ADA (${totalBlok} blok diperiksa).`);
        return;
    }

    hilang.forEach((h) => console.log(`  ${h.jenis.padEnd(7)} '${h.hash}'  (${h.berkas})`));

    if (!tulis) {
        console.log("");
        console.log("Jalankan dengan --tulis untuk menambahkan hash di atas ke CSP.");
        process.exitCode = 1;
        return;
    }

    // Tambahkan hash ke direktif yang tepat: style -> style-src-elem,
    // script -> script-src.
    let cspBaru = csp;
    for (const h of hilang) {
        const direktif = h.jenis === "style" ? "style-src-elem" : "script-src";
        const pola = new RegExp(`(${direktif} [^;]*?)(;|$)`);
        if (!pola.test(cspBaru)) {
            console.error(`Direktif ${direktif} tidak ditemukan di CSP — hash tidak ditambahkan.`);
            process.exit(2);
        }
        cspBaru = cspBaru.replace(pola, (m, isi, akhir) => `${isi} '${h.hash}'${akhir}`);
    }

    nginx = nginx.replace(cspMatch[1], cspBaru);
    fs.writeFileSync(NGINX, nginx, "utf8");
    console.log("");
    console.log(`SELESAI: ${hilang.length} hash ditambahkan ke nginx-nexshop.conf.`);
    console.log("Jangan lupa salin CSP-nya ke /etc/nginx/sites-available/nexshop di server lalu reload nginx.");
}

main();
