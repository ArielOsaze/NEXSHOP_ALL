#!/usr/bin/env node
/**
 * BUMP SEMUA CACHE-BUSTER KE SATU STEMPEL BARU
 * ============================================
 *
 * KENAPA PERLU
 * ------------
 * Berkas JS/CSS pernah dikirim dengan header:
 *
 *   Cache-Control: public, max-age=2592000, immutable
 *
 * `immutable` berarti browser TIDAK AKAN meminta ulang berkas itu selama
 * 30 hari — bahkan saat pengguna menekan reload. Mengubah header di nginx
 * TIDAK membatalkan salinan yang sudah tersimpan di browser; yang sudah
 * tersimpan tetap dipakai sampai masa simpannya habis.
 *
 * Satu-satunya cara memaksa browser mengambil versi baru adalah mengubah
 * URL-nya. Itulah gunanya `?v=`: URL yang berbeda dianggap berkas yang
 * berbeda, jadi tidak ada salinan lama yang bisa dipakai.
 *
 * Karena itu semua `?v=` diganti ke SATU stempel baru sekaligus, dan berkas
 * yang belum punya `?v=` sama sekali diberi — berkas seperti itu paling
 * berbahaya karena URL-nya tidak pernah berubah.
 *
 * PEMAKAIAN
 * ---------
 *   node scripts/bump-cache-buster.js <stempel>
 *   node scripts/bump-cache-buster.js 20261005-bust-2
 */

"use strict";

const fs = require("fs");
const path = require("path");

const AKAR = path.resolve(__dirname, "..");
const FRONTEND = path.join(AKAR, "nexshop-frontend");

const stempel = process.argv[2];
if (!stempel) {
    console.error("  Sebutkan stempel versi. Contoh:");
    console.error("    node scripts/bump-cache-buster.js 20261005-bust-2");
    process.exitCode = 1;
    process.exit();
}

// Hanya aset lokal (diawali "/") yang boleh diberi versi. Aset dari CDN
// tidak kita kendalikan dan URL-nya sudah berisi versi sendiri.
// Semua HTML, TERMASUK di subfolder (admin/, dan seterusnya).
//
// BUG YANG PERNAH TERJADI: dulu baris ini `readdirSync(FRONTEND)` saja --
// TIDAK rekursif. Akibatnya `admin/login.html` dan `admin/dashboard.html`
// TIDAK PERNAH ikut di-bump. Perbaikan CSS Turnstile di `admin-fixes.css`
// jadi tidak pernah sampai ke browser pemilik toko: halamannya masih
// menunjuk URL lama (?v=20261007-anomali-2), dan karena header nginx
// memasang `immutable` 30 hari, browser terus memakai CSS LAMA yang berisi
// bug `display:none` pada anak wadah Turnstile. Gejalanya persis seperti
// yang dilaporkan: "turnstile admin jd ga muncul".
//
// Jadi: telusuri SEMUA subfolder.
function semuaHtml(direktori) {
    const keluar = [];
    for (const entri of fs.readdirSync(direktori, { withFileTypes: true })) {
        // Jangan sentuh node_modules / folder sampah.
        if (entri.isDirectory()) {
            if (entri.name === "node_modules" || entri.name.startsWith(".")) continue;
            keluar.push(...semuaHtml(path.join(direktori, entri.name)));
        } else if (entri.name.endsWith(".html")) {
            keluar.push(path.join(direktori, entri.name));
        }
    }
    return keluar;
}

const berkasHtml = semuaHtml(FRONTEND);

let jumlahGanti = 0;
let jumlahTambah = 0;
const ringkas = [];

for (const jalur of berkasHtml) {
    const asli = fs.readFileSync(jalur, "utf8");
    let isi = asli;

    // 1. Ganti semua ?v=... yang sudah ada.
    // Menerima path absolut ("/x.js") MAUPUN relatif ("x.js"), karena
    // keduanya dipakai di halaman-halaman ini.
    isi = isi.replace(
        /((?:src|href)="(?:\/)?[a-zA-Z0-9._/-]+\.(?:js|css))\?v=[^"&]*/g,
        (_, awalan) => {
            jumlahGanti++;
            return awalan + "?v=" + stempel;
        }
    );

    // 2. Beri ?v= pada aset lokal yang belum punya. Berkas tanpa versi
    //    paling berbahaya: URL-nya tidak pernah berubah, jadi salinan
    //    lama bisa dipakai tanpa batas.
    isi = isi.replace(
        /((?:src|href)="(?:\/)?[a-zA-Z0-9._/-]+\.(?:js|css))"/g,
        (cocok, awalan) => {
            if (/^https?:/.test(awalan)) return cocok;
            jumlahTambah++;
            ringkas.push("    + " + awalan.replace(/^(src|href)="(\/)?/, "") + " (sebelumnya tanpa versi)");
            return awalan + "?v=" + stempel + '"';
        }
    );

    if (isi !== asli) {
        fs.writeFileSync(jalur, isi, "utf8");
    }
}

console.log("  stempel baru      : " + stempel);
console.log("  ?v= diperbarui    : " + jumlahGanti);
console.log("  ?v= ditambahkan   : " + jumlahTambah);
if (ringkas.length) {
    console.log("\n  Berkas yang tadinya TIDAK punya versi (paling berbahaya):");
    ringkas.forEach((r) => console.log(r));
}

console.log("\n  Langkah berikutnya:");
console.log("    node scripts/csp-sync.js --tulis    # HTML berubah -> hash CSP berubah");
console.log("    node scripts/cek-cache-buster.js    # pastikan tidak ada yang basi");
