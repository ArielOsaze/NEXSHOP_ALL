/*
  PERBAIKI KESALAHAN SAYA SENDIRI: TOMBOL DEPOSIT-ACTION
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "warnanya jelek gaenak diliat begitu juga dashboard resellernya"

  KESALAHAN YANG SAYA BUAT:
    Pada perbaikan sebelumnya saya menyasar `.tv-btn-deposit-action`
    dengan anggapan tombolnya berlatar AMBER. Ternyata SALAH -- tombol
    itu latarnya GELAP (rgb(26, 23, 20)), dan warnanya datang dari
    induknya (rgba tembus pandang).

    Akibat perbaikan saya:
        color              : rgb(196, 186, 168)  krem terang  (BENAR)
        -webkit-text-fill : rgb(58, 36, 8)       coklat gelap (DIPAKSA SAYA)
    Karena text-fill menimpa color, teks jadi COKLAT GELAP di latar GELAP
    -> kontras 1,22:1. Teks nyaris tidak terlihat.

    Dua tombol terdampak:
        "Deposit" (di kartu saldo)
        "Cek Status Verifikasi Terkini"

  PELAJARAN:
    Jangan menyasar kelas tombol tanpa memeriksa LATAR EFEKTIFNYA lebih
    dulu. Kelas `.tv-btn-deposit-action` dipakai untuk tombol berlatar
    gelap, bukan berlatar amber.

  PERBAIKAN:
    Batalkan paksaan coklat gelap untuk `.tv-btn-deposit-action`, dan
    kembalikan warna terangnya. Tombol yang BENAR-BENAR berlatar amber
    (#btnSubmitDeposit, #btnDownloadPriceList, #btnRotateApiKey,
    #btnLoginSubmit) tetap gelap teksnya.
*/

const fs = require("fs");
const path = require("path");

const DIR = path.join(process.cwd(), "nexshop-frontend");
const BERKAS = path.join(DIR, "portal-reseller-tombol-amber.css");

let isi = fs.readFileSync(BERKAS, "utf8");

// Buang blok yang salah (yang menyasar .tv-btn-deposit-action sebagai amber)
const mulai = isi.indexOf("/* ── TOMBOL DI DASHBOARD ──");
const akhir = isi.indexOf("/* ── Tombol di dashboard yang memakai kelas umum ──");

if (mulai === -1 || akhir === -1) {
    console.log("  ❌ blok yang salah tidak ketemu");
    process.exit(1);
}

const pengganti = `/* ── TOMBOL DI DASHBOARD ──
   PENTING: kelas .tv-btn-deposit-action TIDAK boleh disamakan dengan
   tombol berlatar amber. Terbukti dari pemeriksaan:
       .tv-btn-deposit-action  latar GELAP rgb(26, 23, 20)
                               teks  krem  rgb(196, 186, 168)  kontras 10,3:1
   Perbaikan sebelumnya salah menyasarnya sehingga teks jadi coklat gelap
   di latar gelap (1,22:1). Sekarang dikembalikan ke warna terangnya.

   Tombol yang BENAR-BENAR berlatar amber adalah yang ber-ID di bawah ini. */

.rs-portal-page #btnSubmitDeposit,
.rs-portal-page #btnSubmitDeposit *,
.rs-portal-page #btnDownloadPriceList,
.rs-portal-page #btnDownloadPriceList *,
.rs-portal-page #btnRotateApiKey,
.rs-portal-page #btnRotateApiKey *,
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

.rs-portal-page #btnSubmitDeposit:hover,
.rs-portal-page #btnDownloadPriceList:hover,
.rs-portal-page #btnRotateApiKey:hover,
.rs-portal-page:has(#sectionDashboard:not([hidden])) #btnSubmitDeposit:hover,
.rs-portal-page:has(#sectionDashboard:not([hidden])) #btnDownloadPriceList:hover,
.rs-portal-page:has(#sectionDashboard:not([hidden])) #btnRotateApiKey:hover {
    background-color: var(--nx-accent-hi, #F2B85C) !important;
    color: var(--nx-accent-ink, #3A2408) !important;
    -webkit-text-fill-color: var(--nx-accent-ink, #3A2408) !important;
}

/* ── TOMBOL BERLATAR GELAP: teks harus TERANG ──
   .tv-btn-deposit-action dan sejenisnya berlatar gelap, jadi teksnya
   WAJIB terang. Ini membatalkan kesalahan perbaikan sebelumnya. */

.rs-portal-page .tv-btn-deposit-action,
.rs-portal-page .tv-btn-deposit-action *,
.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-btn-deposit-action,
.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-btn-deposit-action * {
    color: rgb(196, 186, 168) !important;
    -webkit-text-fill-color: rgb(196, 186, 168) !important;
}

.rs-portal-page .tv-btn-deposit-action:hover,
.rs-portal-page .tv-btn-deposit-action:hover *,
.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-btn-deposit-action:hover,
.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-btn-deposit-action:hover * {
    color: rgb(247, 243, 236) !important;
    -webkit-text-fill-color: rgb(247, 243, 236) !important;
}

`;

isi = isi.slice(0, mulai) + pengganti + isi.slice(akhir);
fs.writeFileSync(BERKAS, isi, "utf8");

console.log(`  ✅ perbaikan kesalahan ditulis ke portal-reseller-tombol-amber.css`);
console.log(`     .tv-btn-deposit-action  -> teks TERANG (latar gelap)`);
console.log(`     #btnSubmitDeposit dll   -> teks GELAP  (latar amber)`);
