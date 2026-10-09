# Cadangan CSS Portal Reseller — Sebelum Perbaikan Warna

Cadangan ini dibuat **10 Oktober 2026** sebelum mengganti warna di CSS portal.

## Kenapa ada cadangan ini

Pemilik toko melaporkan: *"warnanya jelek gaenak diliat begitu juga dashboard
resellernya"*.

Hasil pengukuran: **203 pemakaian warna di luar palet amber** (158 cyan +
45 hijau) tersebar di 10 berkas CSS portal. Tiga keluarga warna bertabrakan
dalam satu halaman, dan beberapa tombol berkontras jauh di bawah standar
WCAG 4,5:1 (terburuk 1,22:1 — teks nyaris tidak terlihat).

## Isi cadangan

Berkas CSS portal dalam keadaan ASLI, sebelum disentuh:

    portal-reseller-arah-baru.css
    portal-reseller-auth.css
    portal-reseller-auth-dark.css
    portal-reseller-auth-pro.css
    portal-reseller-dark.css
    portal-reseller-dashboard.css
    portal-reseller-item-admin.css
    portal-reseller-kolom.css      <- versi awal berkas baru
    portal-reseller-responsif.css
    portal-reseller-selaras-admin.css
    portal-reseller-ui.css

## Cara mengembalikan

    cp backup-css-warna/*.css nexshop-frontend/

## Catatan penting

- Berkas `portal-reseller-*.css` **hanya** dimuat oleh `portal-reseller.html`.
  Sudah diperiksa: `reseller.html` dan `docs-reseller.html` memuat 0 berkas
  portal, jadi halaman `/reseller` dan `/docs-reseller` (desain semula)
  TIDAK tersentuh.
- Perbaikan warna hanya menyentuh berkas portal. `style.css`,
  `marketplace-theme.css`, `reseller.css`, dan `docs-reseller.css` TIDAK
  diubah sesuai arahan pemilik toko.
