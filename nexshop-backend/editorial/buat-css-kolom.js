/*
  PERBAIKI KOLOM BERONGGA DI PORTAL RESELLER
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "ini juga masih banyak yg ga rapi ... poisisnya ga sesuai ga imbang"

  TEMUAN TERUKUR:
    Di portal reseller ada kolom dengan ruang kosong besar:
        wadah 585px, anak 158px + 138px = 296px  ->  SISA 289px (49% kosong)
        wadah 582px, anak 158px + 138px = 296px  ->  SISA 286px
        wadah 1140px, anak 408px + 587px = 995px ->  SISA 145px

  AKAR MASALAH:
    Tiga berkas CSS bertabrakan untuk portal yang sama:
        portal-reseller-auth.css:364
            grid-template-columns: repeat(auto-fit, minmax(min(200px, 100%), 1fr))
        portal-reseller-auth-dark.css:194
            grid-template-columns: 1fr
        portal-reseller-auth-dark.css:480
            grid-template-columns: 1fr

    Pola "auto-fit minmax(200px, 1fr)" di wadah 585px hanya menempati
    2 x 200px = 400px, menyisakan 185px kosong di kanan. Padahal dengan
    "1fr 1fr" atau "repeat(2, 1fr)" kolom akan mengisi penuh.

  PERBAIKAN:
    Ganti pola auto-fit-minmax menjadi pembagian rata yang MENGISI PENUH:
        repeat(auto-fit, minmax(min(200px,100%), 1fr))  ->  repeat(2, minmax(0, 1fr))

  Ditulis sebagai berkas CSS terpisah supaya:
    - tidak menyentuh berkas desain lama (arahan pemilik toko)
    - mudah dibatalkan kalau ada masalah
    - bisa dimuat paling akhir sehingga menang
*/

const fs = require("fs");
const path = require("path");

const CSS = `/*
  ═══════════════════════════════════════════════════════════════════════
  PERBAIKAN KOLOM BERONGGA — PORTAL RESELLER
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "ini juga masih banyak yg ga rapi ... poisisnya ga sesuai ga imbang"

  MASALAH TERUKUR:
    Ada kolom yang hanya terisi separuh, menyisakan ruang kosong besar:
        wadah 585px, isi 158px + 138px = 296px  ->  289px KOSONG (49%)
        wadah 1140px, isi 408px + 587px = 995px ->  145px kosong

  SEBAB:
    Tiga berkas CSS bertabrakan memakai pola:
        grid-template-columns: repeat(auto-fit, minmax(min(200px, 100%), 1fr))

    Pola itu membuat kolom berhenti di lebar minimum (200px) dan tidak
    mengisi sisa ruang. Di wadah 585px, hanya 400px yang terpakai.

  PERBAIKAN:
    Bagi rata dan isi penuh: repeat(2, minmax(0, 1fr))

  Berkas ini dimuat PALING AKHIR supaya aturannya menang.
  ═══════════════════════════════════════════════════════════════════════
*/

/* ── 1. Kolom isian yang berpasangan: bagi rata, isi penuh ── */

/* Grid 2 kolom yang dipakai untuk pasangan isian (email+password,
   nama+whatsapp, NIK+nama toko, dan sejenisnya). */
.tv-auth-card .tv-auth-grid,
.tv-guest-auth-wrap .tv-auth-grid,
.pr-tampil .tv-auth-grid,
form .tv-auth-grid,
.reg-form-grid,
.reg-grid-2,
[class*="auth-grid"],
[class*="form-grid"] {
    display: grid !important;
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
    gap: 14px !important;
    width: 100% !important;
}

/* Di layar sempit, kembali satu kolom supaya tidak sempit */
@media (max-width: 640px) {
    .tv-auth-card .tv-auth-grid,
    .tv-guest-auth-wrap .tv-auth-grid,
    .pr-tampil .tv-auth-grid,
    form .tv-auth-grid,
    .reg-form-grid,
    .reg-grid-2,
    [class*="auth-grid"],
    [class*="form-grid"] {
        grid-template-columns: 1fr !important;
    }
}

/* ── 2. Baris anak yang berpasangan di dalam form ── */

/* Kalau ada wadah yang anaknya mengambang tidak penuh, paksa isi penuh.
   Hanya berlaku untuk wadah DI DALAM kartu portal supaya tidak menyentuh
   halaman lain. */
.tv-auth-card form > div,
.tv-guest-auth-wrap form > div {
    width: 100%;
}

/* ── 3. Grid kolom ganda pada kartu ── */

.tv-auth-card .tv-auth-two-col,
.tv-guest-auth-wrap .tv-auth-two-col {
    display: grid !important;
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
    gap: 14px !important;
}

@media (max-width: 640px) {
    .tv-auth-card .tv-auth-two-col,
    .tv-guest-auth-wrap .tv-auth-two-col {
        grid-template-columns: 1fr !important;
    }
}

/* ── 4. Langkah pendaftaran (stepper) ── */

/* Deretan langkah "Data Diri" dan "Verifikasi Berkas" harus mengisi penuh
   lebar kartu, tidak menggantung di tengah. */
.reg-steps {
    display: flex !important;
    width: 100% !important;
    gap: 10px !important;
    margin: 0 0 20px !important;
    padding: 0 !important;
    list-style: none !important;
}

.reg-steps > li {
    flex: 1 1 0 !important;
    min-width: 0 !important;
    display: flex !important;
    align-items: center !important;
    gap: 8px !important;
    padding: 10px 14px !important;
    border-radius: 10px !important;
}

/* ── 5. Kartu portal: pastikan isinya mengisi penuh lebar ── */

.tv-auth-card > *,
.tv-guest-auth-wrap > * {
    max-width: 100%;
}

.tv-auth-card form,
.tv-guest-auth-wrap form {
    width: 100%;
}

/* ── 6. Jangan biarkan ada elemen yang lebih lebar dari kartunya ── */

.tv-auth-card,
.tv-guest-auth-wrap {
    overflow-x: clip;
}
`;

const tujuan = path.join(__dirname, "nexshop-frontend", "portal-reseller-kolom.css");

// Berkas ini harus ada di repo, bukan di folder kerja server
const jalurRepo = path.join(process.cwd(), "nexshop-frontend", "portal-reseller-kolom.css");
const jalurCadangan = path.join(__dirname, "portal-reseller-kolom.css");

try {
    fs.writeFileSync(jalurRepo, CSS, "utf8");
    console.log(`  ✅ ditulis: nexshop-frontend/portal-reseller-kolom.css (${CSS.split("\n").length} baris)`);
} catch (e) {
    fs.writeFileSync(jalurCadangan, CSS, "utf8");
    console.log(`  ✅ ditulis ke: ${jalurCadangan}`);
}

console.log("");
