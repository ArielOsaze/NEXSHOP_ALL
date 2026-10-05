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
const berkasHtml = fs.readdirSync(FRONTEND).filter((f) => f.endsWith(".html"));

let jumlahGanti = 0;
let jumlahTambah = 0;
const ringkas = [];

for (const berkas of berkasHtml) {
    const jalur = path.join(FRONTEND, berkas);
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
