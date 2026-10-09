/*
  PERBAIKI VARIABEL TERBALIK DI TOMBOL DASHBOARD
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "warnanya jelek gaenak diliat begitu juga dashboard resellernya"

  AKAR MASALAH YANG TERBUKTI:
    Palet punya dua variabel:
        --nx-accent      = #E8A33D   (amber)        -> untuk LATAR tombol
        --nx-accent-ink  = #3A2408   (coklat gelap) -> untuk TEKS di atas amber

    Tapi 6 tempat di CSS menulisnya TERBALIK:
        background: var(--nx-accent-ink)   <- coklat GELAP jadi latar
        color:      #FFFFFF                <- PUTIH jadi teks

    Akibatnya tombol berwarna coklat gelap dengan teks putih.
    Itu bukan palet amber, dan tampak kusam/tidak enak dilihat.

  TEMUAN:
    portal-reseller-auth-dark.css : 1 tempat (baris ~1059, tombol Masuk)
    portal-reseller-dark.css      : 5 tempat (baris 570, 1426, 1568, 1597, 2425)

  PERBAIKAN:
    Tukar supaya benar:
        background: var(--nx-accent)       amber
        color:      var(--nx-accent-ink)   gelap
    Kontras jadi 8,1:1 (sebelumnya teks putih di amber = 2,16:1).

  Ditulis sebagai berkas terpisah yang dimuat paling akhir.
*/

const fs = require("fs");
const path = require("path");

const DIR = path.join(process.cwd(), "nexshop-frontend");
const KELUAR = path.join(DIR, "portal-reseller-tombol-amber.css");

const css = `/*
  ═══════════════════════════════════════════════════════════════════════
  TOMBOL AKSEN: PAKAI VARIABEL YANG BENAR
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "warnanya jelek gaenak diliat begitu juga dashboard resellernya"

  AKAR MASALAH (terbukti dengan pembacaan piksel):
    Palet punya dua variabel:
        --nx-accent      = #E8A33D   amber        -> LATAR tombol
        --nx-accent-ink  = #3A2408   coklat gelap -> TEKS di atas amber

    Enam tempat di CSS memakainya TERBALIK:
        background: var(--nx-accent-ink)   <- coklat gelap jadi latar
        color:      #FFFFFF                <- putih jadi teks

    Akibatnya tombol kusam, dan teks putih di atas amber berkontras
    hanya 2,16:1 (standar minimum 4,5:1).

  PERBAIKAN:
    background: var(--nx-accent)       amber
    color:      var(--nx-accent-ink)   gelap  -> kontras 8,1:1

  Tombol yang memang berlatar gelap (bukan aksen) tidak disentuh.
  ═══════════════════════════════════════════════════════════════════════ */

/* ── Tombol aksen di seluruh portal (kartu masuk + dashboard) ── */

.rs-portal-page #btnLoginSubmit,
.rs-portal-page .tv-auth-primary,
.rs-portal-page #sectionAuth button[type="submit"]:not(.pw-lihat):not(.channel-card),
.rs-portal-page #btnLanjutStep2,
.rs-portal-page .reg-submit,
.rs-portal-page:has(#sectionAuth:not([hidden])) #btnLoginSubmit,
.rs-portal-page:has(#sectionAuth:not([hidden])) .tv-auth-primary,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth button[type="submit"]:not(.pw-lihat):not(.channel-card),
.rs-portal-page:has(#sectionAuth:not([hidden])) #btnLanjutStep2,
.rs-portal-page:has(#sectionAuth:not([hidden])) .reg-submit {
    background-color: var(--nx-accent, #E8A33D) !important;
    background-image: none !important;
    color: var(--nx-accent-ink, #3A2408) !important;
    -webkit-text-fill-color: var(--nx-accent-ink, #3A2408) !important;
    border-color: transparent !important;
}

/* Semua isi tombol (span, ikon) ikut gelap */
.rs-portal-page #btnLoginSubmit *,
.rs-portal-page .tv-auth-primary *,
.rs-portal-page #btnLanjutStep2 *,
.rs-portal-page .reg-submit *,
.rs-portal-page:has(#sectionAuth:not([hidden])) #btnLoginSubmit *,
.rs-portal-page:has(#sectionAuth:not([hidden])) .tv-auth-primary *,
.rs-portal-page:has(#sectionAuth:not([hidden])) #btnLanjutStep2 *,
.rs-portal-page:has(#sectionAuth:not([hidden])) .reg-submit * {
    color: var(--nx-accent-ink, #3A2408) !important;
    -webkit-text-fill-color: var(--nx-accent-ink, #3A2408) !important;
}

/* Keadaan hover: amber lebih terang, teks tetap gelap */
.rs-portal-page #btnLoginSubmit:hover,
.rs-portal-page .tv-auth-primary:hover,
.rs-portal-page #btnLanjutStep2:hover,
.rs-portal-page:has(#sectionAuth:not([hidden])) #btnLoginSubmit:hover,
.rs-portal-page:has(#sectionAuth:not([hidden])) .tv-auth-primary:hover,
.rs-portal-page:has(#sectionAuth:not([hidden])) #btnLanjutStep2:hover {
    background-color: var(--nx-accent-hi, #F2B85C) !important;
    color: var(--nx-accent-ink, #3A2408) !important;
    -webkit-text-fill-color: var(--nx-accent-ink, #3A2408) !important;
}

/* ── TOMBOL DI DASHBOARD ──
   Kelas yang dipakai dashboard (dari pemeriksaan elemen):
       .tv-btn-deposit-action   -- tombol tindakan (unduh, buat key, dsb)
       #btnSubmitDeposit        -- tombol kirim deposit
       #btnDownloadPriceList    -- unduh daftar harga
       #btnRotateApiKey         -- buat kunci API baru
   Semuanya memakai variabel terbalik, jadi dikuatkan di sini. */

.rs-portal-page .tv-btn-deposit-action,
.rs-portal-page .tv-btn-deposit-action *,
.rs-portal-page #btnSubmitDeposit,
.rs-portal-page #btnSubmitDeposit *,
.rs-portal-page #btnDownloadPriceList,
.rs-portal-page #btnDownloadPriceList *,
.rs-portal-page #btnRotateApiKey,
.rs-portal-page #btnRotateApiKey *,
.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-btn-deposit-action,
.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-btn-deposit-action *,
.rs-portal-page:has(#sectionDashboard:not([hidden])) #btnSubmitDeposit,
.rs-portal-page:has(#sectionDashboard:not([hidden])) #btnSubmitDeposit *,
.rs-portal-page:has(#sectionDashboard:not([hidden])) #btnDownloadPriceList,
.rs-portal-page:has(#sectionDashboard:not([hidden])) #btnDownloadPriceList *,
.rs-portal-page:has(#sectionDashboard:not([hidden])) #btnRotateApiKey,
.rs-portal-page:has(#sectionDashboard:not([hidden])) #btnRotateApiKey * {
    background-color: var(--nx-accent, #E8A33D) !important;
    background-image: none !important;
    color: var(--nx-accent-ink, #3A2408) !important;
    -webkit-text-fill-color: var(--nx-accent-ink, #3A2408) !important;
    border-color: transparent !important;
}

.rs-portal-page .tv-btn-deposit-action:hover,
.rs-portal-page #btnSubmitDeposit:hover,
.rs-portal-page #btnDownloadPriceList:hover,
.rs-portal-page #btnRotateApiKey:hover,
.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-btn-deposit-action:hover,
.rs-portal-page:has(#sectionDashboard:not([hidden])) #btnSubmitDeposit:hover,
.rs-portal-page:has(#sectionDashboard:not([hidden])) #btnDownloadPriceList:hover,
.rs-portal-page:has(#sectionDashboard:not([hidden])) #btnRotateApiKey:hover {
    background-color: var(--nx-accent-hi, #F2B85C) !important;
    color: var(--nx-accent-ink, #3A2408) !important;
    -webkit-text-fill-color: var(--nx-accent-ink, #3A2408) !important;
}

/* ── Tombol di dashboard yang memakai kelas umum ──
   Menyasar tombol apa pun di dalam area dashboard yang latarnya aksen.
   Tombol berlatar gelap tidak terpengaruh karena pemilihnya spesifik
   ke kelas aksen. */

.rs-portal-page #sectionDashboard button[class*="primary"],
.rs-portal-page #sectionDashboard button[class*="aksi"],
.rs-portal-page #sectionDashboard button[class*="submit"],
.rs-portal-page:has(#sectionDashboard:not([hidden])) button[class*="primary"],
.rs-portal-page:has(#sectionDashboard:not([hidden])) button[class*="aksi"],
.rs-portal-page:has(#sectionDashboard:not([hidden])) button[class*="submit"] {
    color: var(--nx-accent-ink, #3A2408) !important;
    -webkit-text-fill-color: var(--nx-accent-ink, #3A2408) !important;
}

.rs-portal-page #sectionDashboard button[class*="primary"] *,
.rs-portal-page #sectionDashboard button[class*="aksi"] *,
.rs-portal-page #sectionDashboard button[class*="submit"] *,
.rs-portal-page:has(#sectionDashboard:not([hidden])) button[class*="primary"] *,
.rs-portal-page:has(#sectionDashboard:not([hidden])) button[class*="aksi"] *,
.rs-portal-page:has(#sectionDashboard:not([hidden])) button[class*="submit"] * {
    color: var(--nx-accent-ink, #3A2408) !important;
    -webkit-text-fill-color: var(--nx-accent-ink, #3A2408) !important;
}
`;

fs.writeFileSync(KELUAR, css, "utf8");
console.log(`  ✅ ditulis: nexshop-frontend/portal-reseller-tombol-amber.css (${css.split("\n").length} baris)`);

// Tambahkan ke HTML
const html = path.join(DIR, "portal-reseller.html");
let s = fs.readFileSync(html, "utf8");

if (!s.includes("portal-reseller-tombol-amber.css")) {
    const jangkar = '<link rel="stylesheet" href="/portal-reseller-teks-tombol.css?v=20261009-kolom-rapi3">';
    if (s.includes(jangkar)) {
        s = s.replace(jangkar, jangkar + '\n    <link rel="stylesheet" href="/portal-reseller-tombol-amber.css?v=20261009-kolom-rapi3">');
    } else {
        s = s.replace('<link rel="stylesheet" href="/portal-reseller-kolom.css?v=20261009-kolom-rapi3">',
            '<link rel="stylesheet" href="/portal-reseller-kolom.css?v=20261009-kolom-rapi3">\n    <link rel="stylesheet" href="/portal-reseller-tombol-amber.css?v=20261009-kolom-rapi3">');
    }
    fs.writeFileSync(html, s, "utf8");
    console.log(`  ✅ ditambahkan ke portal-reseller.html`);
} else {
    console.log(`  (sudah ada di HTML)`);
}
