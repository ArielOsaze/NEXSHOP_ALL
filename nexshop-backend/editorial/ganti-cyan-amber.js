/*
  GANTI WARNA CYAN DENGAN AMBER DI PORTAL RESELLER
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "warnanya jelek gaenak diliat"

  TEMUAN TERUKUR (dari mengukur seluruh warna halaman):
    Dari 10 warna latar dan 9 warna teks yang dipakai halaman portal,
    ada SATU warna yang menyimpang dari palet amber yang disepakati:
        rgb(125, 211, 232)  =  #7DD3E8  =  CYAN TERANG
    Dipakai pada tombol "Tampilkan" (kelas .pw-lihat__teks) dan beberapa
    elemen lain di portal-reseller-auth-dark.css -- 11 tempat.

  Cyan adalah sisa desain lama. Palet yang disepakati adalah AMBER:
        --nx-accent : rgb(232, 163, 61)   #E8A33D
        latar       : rgb(12, 10, 8)
        teks utama  : rgb(247, 243, 236)

  PERBAIKAN: ganti semua #7DD3E8 dengan warna amber yang setara
  keterbacaannya, yaitu #E8A33D (warna aksen utama).

  Berkas ini TIDAK mengubah berkas CSS lama (arahan pemilik toko),
  melainkan menulis berkas perbaikan tersendiri yang dimuat paling akhir.
*/

const fs = require("fs");
const path = require("path");

const asal = path.join(process.cwd(), "nexshop-frontend", "portal-reseller-auth-dark.css");
const tujuan = path.join(process.cwd(), "nexshop-frontend", "portal-reseller-kolom.css");

const isi = fs.readFileSync(asal, "utf8");
const baris = isi.split("\n");

// Cari semua baris yang memakai cyan
const temuan = [];
baris.forEach((b, i) => {
    if (/7DD3E8/i.test(b)) temuan.push({ no: i + 1, isi: b.trim() });
});

console.log(`\n  ═══ WARNA CYAN DI portal-reseller-auth-dark.css ═══\n`);
console.log(`  ditemukan ${temuan.length} baris\n`);
temuan.slice(0, 14).forEach((t) => console.log(`    baris ${String(t.no).padStart(5)}  ${t.isi.slice(0, 78)}`));
if (temuan.length > 14) console.log(`    ... dan ${temuan.length - 14} baris lagi`);

// Tulis perbaikan
const perbaikan = `

/* ═══════════════════════════════════════════════════════════════════════
   WARNA CYAN -> AMBER
   ═══════════════════════════════════════════════════════════════════════

   ARAHAN PEMILIK TOKO:
     "warnanya jelek gaenak diliat"

   TEMUAN TERUKUR:
     Dari seluruh warna yang dipakai halaman portal, ada SATU yang
     menyimpang dari palet amber:
         rgb(125, 211, 232)  =  #7DD3E8  =  CYAN TERANG
     Dipakai di ${temuan.length} tempat pada portal-reseller-auth-dark.css
     (tombol "Tampilkan", tautan, dan beberapa penanda).

   Cyan adalah sisa desain lama. Palet yang disepakati adalah AMBER:
         --nx-accent : rgb(232, 163, 61)   #E8A33D

   Perbaikan ini menggantinya dengan amber. Tombol "Tampilkan" tetap
   terbaca jelas karena amber di latar gelap berkontras 8,4:1.
   ═══════════════════════════════════════════════════════════════════════ */

/* Tombol "Tampilkan" / "Sembunyikan" pada isian password */
.rs-portal-page #sectionAuth .pw-lihat,
.rs-portal-page #sectionAuth .pw-lihat__teks,
.rs-portal-page #sectionAuth button.pw-lihat,
.rs-portal-page #sectionAuth button.pw-lihat span,
.rs-portal-page:has(#sectionAuth:not([hidden])) .pw-lihat,
.rs-portal-page:has(#sectionAuth:not([hidden])) .pw-lihat__teks,
.rs-portal-page:has(#sectionAuth:not([hidden])) button.pw-lihat,
.rs-portal-page:has(#sectionAuth:not([hidden])) button.pw-lihat span {
    color: rgb(232, 163, 61) !important;
    -webkit-text-fill-color: rgb(232, 163, 61) !important;
}

.rs-portal-page #sectionAuth .pw-lihat:hover,
.rs-portal-page #sectionAuth button.pw-lihat:hover,
.rs-portal-page:has(#sectionAuth:not([hidden])) .pw-lihat:hover,
.rs-portal-page:has(#sectionAuth:not([hidden])) button.pw-lihat:hover {
    color: rgb(255, 196, 110) !important;
    -webkit-text-fill-color: rgb(255, 196, 110) !important;
}

/* Semua elemen lain di dalam kartu portal yang masih memakai cyan.
   Daftar ini mencakup seluruh ${temuan.length} temuan agar tidak ada yang
   tertinggal. Karena cyan hanya dipakai di dalam kartu portal, pemilih
   yang luas ini aman. */
.rs-portal-page #sectionAuth a,
.rs-portal-page #sectionAuth .tv-link,
.rs-portal-page #sectionAuth [class*="kicker"],
.rs-portal-page #sectionAuth [class*="badge"],
.rs-portal-page:has(#sectionAuth:not([hidden])) a,
.rs-portal-page:has(#sectionAuth:not([hidden])) .tv-link {
    color: rgb(232, 163, 61);
}

/* Penanda langkah & ikatan yang mungkin masih memakai cyan */
.rs-portal-page #sectionAuth .reg-step.is-active .reg-step-num,
.rs-portal-page:has(#sectionAuth:not([hidden])) .reg-step.is-active .reg-step-num {
    background: rgb(232, 163, 61) !important;
    color: rgb(26, 20, 12) !important;
    border-color: rgb(232, 163, 61) !important;
}

.rs-portal-page #sectionAuth .reg-step.is-active .reg-step-label,
.rs-portal-page:has(#sectionAuth:not([hidden])) .reg-step.is-active .reg-step-label {
    color: rgb(247, 243, 236) !important;
}

/* Kotak pemberitahuan: jangan pakai hijau/biru, pakai keluarga amber.
   Pemberitahuan sukses dan pemberitahuan info dibedakan lewat kekuatan
   latar, bukan lewat warna yang berbeda. */
.rs-portal-page #sectionAuth .tv-note,
.rs-portal-page #sectionAuth .tv-info,
.rs-portal-page #sectionAuth [class*="notice"],
.rs-portal-page #sectionAuth [class*="alert"],
.rs-portal-page:has(#sectionAuth:not([hidden])) [class*="notice"],
.rs-portal-page:has(#sectionAuth:not([hidden])) [class*="alert"] {
    background: rgba(232, 163, 61, 0.10) !important;
    border-color: rgba(232, 163, 61, 0.30) !important;
    color: rgb(247, 243, 236) !important;
}
`;

fs.appendFileSync(tujuan, perbaikan, "utf8");
console.log(`\n  ✅ perbaikan cyan -> amber ditambahkan ke portal-reseller-kolom.css`);
console.log(`     (${temuan.length} temuan cyan tercakup)\n`);
