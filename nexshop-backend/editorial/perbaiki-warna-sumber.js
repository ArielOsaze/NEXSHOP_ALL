/*
  PERBAIKI WARNA TOMBOL DI SUMBERNYA (BUKAN LEWAT BERKAS TAMBAHAN)
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "warnanya jelek gaenak diliat begitu juga dashboard resellernya"

  KENAPA PERLU MEMPERBAIKI SUMBERNYA:
    Perbaikan lewat berkas tambahan GAGAL karena kekhususan (specificity):
        punyaku   : ... #sectionAuth button[type="submit"] *      (1 elemen)
        aslinya   : ... #sectionAuth button[type="submit"] span   (2 elemen)
    Aturan aslinya menang, jadi <span> di dalam tombol tetap putih
    (kontras 2,16:1 di atas amber). Terbukti di verifikasi produksi.

  MASALAH NYATA YANG DIPERBAIKI:

  (A) portal-reseller-auth-dark.css baris ~1044
      Memaksa SEMUA isi tombol jadi PUTIH:
          button[type="submit"] span, .tv-auth-primary span, ... { #FFFFFF }
      Komentarnya berbunyi "paksa span di dalam tombol berlatar CYAN supaya
      putih" -- sisa desain lama. Sekarang tombolnya AMBER, jadi teks putih
      SALAH (kontras 2,16:1). Seharusnya teks GELAP (8,1:1).

  (B) portal-reseller-auth-dark.css baris ~1057
          background-color: var(--nx-accent-ink)   <- coklat GELAP jadi latar
          color: #FFFFFF
      Variabel 'ink' adalah untuk TEKS di atas aksen, bukan untuk latar.
      Seharusnya: background var(--nx-accent) amber, color var(--nx-accent-ink).

  (C) portal-reseller-dark.css baris ~570
      Sama: background var(--dk-accent-ink) + teks putih, untuk .tv-btn,
      .tv-btn-deposit-action, .tv-btn-buy, .tv-auth-primary.

      PENTING: `.tv-btn-deposit-action` dipakai untuk tombol berlatar GELAP
      di dashboard (terbukti: latar rgb(26,23,20), teks krem 10,3:1).
      Jadi kelas itu HARUS tetap teks terang. Yang perlu diubah hanya yang
      benar-benar berlatar amber.

  CARA KERJA:
    Mengedit langsung berkas CSS-nya (cadangan sudah ada di
    backup-css-warna/). Setiap penggantian dicetak supaya bisa diperiksa.
*/

const fs = require("fs");
const path = require("path");

const DIR = path.join(process.cwd(), "nexshop-frontend");
const CADANGAN = path.join(process.cwd(), "backup-css-warna");

let totalUbah = 0;

/** Ganti satu potongan teks, laporkan hasilnya. */
function ganti(namaBerkas, lama, baru, keterangan) {
    const jalur = path.join(DIR, namaBerkas);
    let isi = fs.readFileSync(jalur, "utf8");

    if (!isi.includes(lama)) {
        console.log(`  ⚠️  TIDAK KETEMU di ${namaBerkas}: ${keterangan}`);
        return false;
    }

    const jumlah = isi.split(lama).length - 1;
    isi = isi.split(lama).join(baru);
    fs.writeFileSync(jalur, isi, "utf8");

    console.log(`  ✅ ${namaBerkas}: ${keterangan} (${jumlah} tempat)`);
    totalUbah += jumlah;
    return true;
}

console.log(`\n  ═══ PERBAIKI WARNA TOMBOL DI SUMBERNYA ═══\n`);

// ══ (A) auth-dark.css: isi tombol jangan dipaksa putih ══
ganti(
    "portal-reseller-auth-dark.css",
    `.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth button[type="submit"] span,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth .tv-auth-primary span,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth #btnLoginSubmit span,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth button[type="submit"] *,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth .tv-auth-primary * {
    color: #FFFFFF !important;
    -webkit-text-fill-color: #FFFFFF !important;
}`,
    `/* DIPERBAIKI: tombol berlatar AMBER wajib berteks GELAP.
   Sebelumnya di sini dipaksa PUTIH dengan komentar "tombol berlatar cyan" --
   itu sisa desain lama. Putih di atas amber hanya 2,16:1 (min 4,5:1). */
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth button[type="submit"] span,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth .tv-auth-primary span,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth #btnLoginSubmit span,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth #btnLanjutStep2 span,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth button[type="submit"] *,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth .tv-auth-primary *,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth #btnLanjutStep2 * {
    color: var(--nx-accent-ink, #3A2408) !important;
    -webkit-text-fill-color: var(--nx-accent-ink, #3A2408) !important;
}`,
    "isi tombol: putih -> gelap"
);

// ══ (B) auth-dark.css: latar tombol pakai variabel yang benar ══
ganti(
    "portal-reseller-auth-dark.css",
    `/* Tombol "Masuk ke Konsol Distributor" -- pastikan latar cyan penuh */
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth #btnLoginSubmit,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth .tv-auth-primary {
    background-color: var(--nx-accent-ink) !important;
    background-image: none !important;
    color: #FFFFFF !important;
    -webkit-text-fill-color: #FFFFFF !important;`,
    `/* DIPERBAIKI: tombol berlatar AMBER.
   Sebelumnya memakai var(--nx-accent-ink) = coklat GELAP sebagai LATAR,
   padahal variabel 'ink' untuk TEKS di atas aksen. Terbalik. */
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth #btnLoginSubmit,
.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth .tv-auth-primary {
    background-color: var(--nx-accent, #E8A33D) !important;
    background-image: none !important;
    color: var(--nx-accent-ink, #3A2408) !important;
    -webkit-text-fill-color: var(--nx-accent-ink, #3A2408) !important;`,
    "latar tombol: coklat gelap -> amber"
);

// ══ (C) dark.css: pisahkan tombol amber dari tombol berlatar gelap ══
ganti(
    "portal-reseller-dark.css",
    `.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-btn,
.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-btn-deposit-action,
.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-btn-buy,
.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-auth-primary {
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    gap: 8px !important;
    min-height: 38px !important;
    padding: 0 14px !important;
    border: 1px solid transparent !important;
    border-radius: var(--dk-r-sm) !important;
    background: var(--dk-accent-ink) !important;
    color: #FFFFFF !important;
    -webkit-text-fill-color: #FFFFFF !important;`,
    `/* DIPERBAIKI: dua kelompok tombol dipisah.

   SEBELUMNYA: keempat kelas disamakan -- latar var(--dk-accent-ink) coklat
   gelap + teks putih. Dua masalah:
     1. Variabel 'ink' dipakai sebagai LATAR (terbalik; 'ink' untuk TEKS)
     2. .tv-btn-deposit-action sebenarnya berlatar GELAP, jadi teks putih
        memang benar untuk kelas itu

   SEKARANG:
     - .tv-btn-deposit-action  : tetap berlatar gelap, teks TERANG (benar)
     - .tv-btn, .tv-btn-buy, .tv-auth-primary : berlatar AMBER, teks GELAP */

.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-btn-deposit-action {
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    gap: 8px !important;
    min-height: 38px !important;
    padding: 0 14px !important;
    border: 1px solid transparent !important;
    border-radius: var(--dk-r-sm) !important;
    background: transparent !important;
    color: rgb(196, 186, 168) !important;
    -webkit-text-fill-color: rgb(196, 186, 168) !important;`,
    "pisahkan tombol gelap dari tombol amber"
);

// ══ (C2) tambahkan aturan untuk tombol amber setelahnya ══
{
    const jalur = path.join(DIR, "portal-reseller-dark.css");
    let isi = fs.readFileSync(jalur, "utf8");

    const jangkar = `.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-btn-deposit-action {
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    gap: 8px !important;
    min-height: 38px !important;
    padding: 0 14px !important;
    border: 1px solid transparent !important;
    border-radius: var(--dk-r-sm) !important;
    background: transparent !important;
    color: rgb(196, 186, 168) !important;
    -webkit-text-fill-color: rgb(196, 186, 168) !important;`;

    const tambahan = `

/* Tombol dashboard yang BENAR-BENAR berlatar amber: teks wajib GELAP.
   Kontras amber + teks gelap = 8,1:1 (sebelumnya putih di amber 2,16:1). */
.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-btn,
.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-btn-buy,
.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-auth-primary,
.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-btn *,
.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-btn-buy *,
.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-auth-primary * {
    background-color: var(--nx-accent, #E8A33D) !important;
    background-image: none !important;
    color: var(--nx-accent-ink, #3A2408) !important;
    -webkit-text-fill-color: var(--nx-accent-ink, #3A2408) !important;
}

.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-btn:hover,
.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-btn-buy:hover,
.rs-portal-page:has(#sectionDashboard:not([hidden])) .tv-auth-primary:hover {
    background-color: var(--nx-accent-hi, #F2B85C) !important;
    color: var(--nx-accent-ink, #3A2408) !important;
    -webkit-text-fill-color: var(--nx-accent-ink, #3A2408) !important;
}`;

    if (!isi.includes("Tombol dashboard yang BENAR-BENAR berlatar amber")) {
        isi = isi.replace(jangkar, jangkar + tambahan);
        fs.writeFileSync(jalur, isi, "utf8");
        console.log(`  ✅ portal-reseller-dark.css: tambah aturan tombol amber dashboard`);
        totalUbah++;
    } else {
        console.log(`  (aturan tombol amber dashboard sudah ada)`);
    }
}

console.log(`\n  TOTAL penggantian: ${totalUbah}\n`);
console.log(`  cadangan asli: backup-css-warna/\n`);
