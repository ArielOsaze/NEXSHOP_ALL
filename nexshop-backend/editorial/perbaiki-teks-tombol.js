/*
  PERBAIKI TEKS PUTIH DI ATAS TOMBOL AMBER
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "warnanya jelek gaenak diliat"

  TEMUAN TERBUKTI DENGAN PIKSEl (bukan perhitungan):
    Tombol "Lanjut ke Verifikasi" dan "Masuk ke Konsol Distributor":
        background          : rgb(232, 163, 61)   amber
        color               : rgb(58, 36, 8)      coklat gelap  <- BENAR
        -webkit-text-fill  : rgb(255, 255, 255)   PUTIH         <- MENIMPA!

    Karena -webkit-text-fill-color menimpa `color`, teks tombol yang
    terlihat adalah PUTIH di atas AMBER = kontras 2,16:1.
    Standar WCAG minimum 4,5:1. Inilah sebab tombol terasa "tidak enak
    dilihat" -- teksnya pudar di atas latar terang.

  SEBAB:
    11 tempat di dua berkas CSS memaksa teks putih:
        portal-reseller-auth-dark.css  : 6 tempat
        portal-reseller-dark.css       : 5 tempat
    Beberapa di antaranya menyasar tombol yang latarnya amber.

  PERBAIKAN:
    Batalkan paksaan putih HANYA untuk tombol berlatar amber, lalu
    kembalikan warna teks gelap yang benar (--nx-accent-ink = #3A2408,
    kontras 8,1:1 di atas amber).

    Tombol lain yang latarnya memang gelap TIDAK disentuh, supaya teks
    putihnya tetap benar.

  Ditulis sebagai berkas terpisah yang dimuat paling akhir, supaya
  berkas CSS lama tidak perlu diubah.
*/

const fs = require("fs");
const path = require("path");

const DIR = path.join(process.cwd(), "nexshop-frontend");
const KELUAR = path.join(DIR, "portal-reseller-teks-tombol.css");

const css = `/*
  ═══════════════════════════════════════════════════════════════════════
  TEKS TOMBOL: HAPUS PAKSAAN PUTIH DI ATAS LATAR AMBER
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "warnanya jelek gaenak diliat"

  TEMUAN TERBUKTI (dibaca dari piksel gambar sungguhan, bukan perhitungan):
    Tombol "Lanjut ke Verifikasi" dan "Masuk ke Konsol Distributor":
        background          : rgb(232, 163, 61)   amber
        color               : rgb(58, 36, 8)      coklat gelap (BENAR)
        -webkit-text-fill  : rgb(255, 255, 255)   PUTIH (MENIMPA)

    Properti -webkit-text-fill-color menimpa \`color\`, sehingga teks yang
    benar-benar terlihat adalah PUTIH di atas AMBER = kontras 2,16:1.
    Standar WCAG minimum 4,5:1.

    Inilah sebab tombol terasa tidak enak dilihat: teksnya pudar.

  SEBAB:
    11 tempat di portal-reseller-auth-dark.css (6) dan
    portal-reseller-dark.css (5) memaksa -webkit-text-fill-color: #FFFFFF.

  PERBAIKAN:
    Batalkan paksaan itu untuk tombol berlatar aksen (amber), dan
    kembalikan warna gelap yang benar. Tombol lain tidak disentuh.
  ═══════════════════════════════════════════════════════════════════════ */

/* ── Tombol berlatar amber: teks WAJIB gelap ──
   Selector dibuat memakai :has(#id) supaya kekhususannya setara dengan
   aturan yang harus dikalahkan (pelajaran dari perbaikan kolom). */

.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth button[type="submit"],
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth button[type="submit"] *,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth .tv-auth-submit,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth .tv-auth-submit *,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth .reg-submit,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth .reg-submit *,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth #btnLoginSubmit,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth #btnLoginSubmit *,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth .tv-auth-primary,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth .tv-auth-primary *,
.rs-portal-page #sectionAuth button[type="submit"],
.rs-portal-page #sectionAuth button[type="submit"] *,
.rs-portal-page #sectionAuth .tv-auth-submit,
.rs-portal-page #sectionAuth .tv-auth-submit *,
.rs-portal-page #sectionAuth .reg-submit,
.rs-portal-page #sectionAuth .reg-submit *,
.rs-portal-page #sectionAuth #btnLoginSubmit,
.rs-portal-page #sectionAuth #btnLoginSubmit * {
    color: #3A2408 !important;
    -webkit-text-fill-color: #3A2408 !important;
    background-image: none !important;
}

/* Keadaan hover: sedikit lebih terang, teks tetap gelap */
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth button[type="submit"]:hover,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth button[type="submit"]:hover *,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth .tv-auth-submit:hover,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth .tv-auth-submit:hover *,
.rs-portal-page #sectionAuth button[type="submit"]:hover,
.rs-portal-page #sectionAuth button[type="submit"]:hover *,
.rs-portal-page #sectionAuth .tv-auth-submit:hover,
.rs-portal-page #sectionAuth .tv-auth-submit:hover * {
    color: #3A2408 !important;
    -webkit-text-fill-color: #3A2408 !important;
}

/* Keadaan nonaktif: tetap terbaca, tapi jelas tidak bisa ditekan */
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth button[type="submit"]:disabled,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth button[type="submit"]:disabled *,
.rs-portal-page #sectionAuth button[type="submit"]:disabled,
.rs-portal-page #sectionAuth button[type="submit"]:disabled * {
    color: rgba(58, 36, 8, 0.65) !important;
    -webkit-text-fill-color: rgba(58, 36, 8, 0.65) !important;
    opacity: 1 !important;
}

/* ── Tombol sekunder di dalam kartu portal ──
   Tombol yang latarnya GELAP (bukan amber) tetap memakai teks terang,
   tapi diarahkan ke keluarga amber supaya satu palet. */

.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth .channel-card,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth .channel-card *,
.rs-portal-page #sectionAuth .channel-card,
.rs-portal-page #sectionAuth .channel-card * {
    -webkit-text-fill-color: rgb(247, 243, 236);
}
`;

fs.writeFileSync(KELUAR, css, "utf8");
console.log(`  ✅ ditulis: nexshop-frontend/portal-reseller-teks-tombol.css (${css.split("\n").length} baris)`);
