"""Ganti 35 gaya inline di JS dengan kelas.

KENAPA INI PENTING
------------------
CSP halaman ini memakai `style-src-attr 'none'`, yang MEMBLOCK semua atribut
style inline. Jadi setiap `style="..."` di template JS diam-diam tidak
terpakai. Yang tadinya tidak terlihat:

  - warna angka mutasi saldo (masuk hijau / keluar merah)
  - warna pesan error
  - teks "tidak ada data" di tabel
  - ukuran & warna label kecil
  - avatar pengguna (32x32 bulat)

Semua diganti kelas yang sudah ada / ditambahkan di portal-reseller-ui.css.
"""
import re

p = 'nexshop-frontend/portal-reseller.html'
s = open(p, encoding='utf-8').read()
awal = len(s)

# Peta: gaya inline -> kelas. Ditulis spesifik supaya tidak salah ganti.
PETA = [
    # Pesan kosong di tabel / grid
    ('text-align:center;padding:2rem;color:#475467;', 'pr-teks-kosong'),
    ('grid-column:1/-1;text-align:center;padding:3rem;color:#475467;', 'pr-teks-kosong'),
    ('grid-column:1/-1;text-align:center;color:#ef4444;padding:2rem;', 'pr-teks-kosong is-gagal'),
    ('grid-column:1/-1;color:#475467;font-size:0.84rem;padding:1rem;', 'pr-teks-kosong'),
    ('text-align:center;color:#ef4444;padding:1.5rem;', 'pr-teks-kosong is-gagal'),
    ('color:#475467;font-size:0.84rem;padding:1rem;', 'pr-teks-kosong'),

    # Label & teks kecil
    ('font-size:0.7rem;opacity:0.7;', 'pr-teks-kecil'),
    ('font-size:0.78rem;color:#475467;', 'pr-teks-bantu'),
    ('color:#475467;font-size:0.86rem;', 'pr-teks-bantu'),
    ('color:#344054;font-size:0.82rem;', 'pr-teks-bantu'),
    ('font-size:0.75rem;color:#344054;', 'pr-teks-bantu'),
    ('color:#344054;', 'pr-teks-utama'),
    ('color:#475467;text-decoration:line-through;', 'pr-teks-coret'),

    # Nilai & angka
    ('font-weight:700;color:#ffffff;', 'pr-nilai-terang'),
    ('font-weight:800;color:#075fd3;', 'pr-nilai-utama'),
    ('font-weight:700;color:#075fd3;', 'pr-nilai-utama'),
    ('color:#60a5fa;', 'pr-nilai-aksen'),
    ('font-weight:700;color:#60a5fa;', 'pr-nilai-aksen'),

    # Pesan error
    ('color:#b42318;font-size:0.86rem;', 'pr-pesan-gagal'),

    # Tata letak
    ('flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;', 'pr-potong-teks'),
    ('min-width:0;flex:1;', 'pr-isi-lentur'),
    ('flex:1;', 'pr-lentur'),
    ('margin-top:0.75rem;', 'pr-jarak-atas'),

    # Avatar
    ('width:32px;height:32px;border-radius:8px;object-fit:cover;background:#0f172a;', 'pr-avatar-kecil'),
]

n = 0
for lama, kelas in PETA:
    # Bentuk: style="LAMA"
    pola = re.compile(r'(?<![\w-])style="' + re.escape(lama) + r'"')
    s, c = pola.subn(f'class="{kelas}"', s)
    n += c

open(p, 'w', encoding='utf-8').write(s)

# Sisa yang belum tertangani
sisa = re.findall(r'(?<![\w-])style="([^"]*)"', s)
print(f"  gaya inline diganti: {n}")
print(f"  sisa               : {len(sisa)}")
for k in sorted(set(sisa)):
    print(f"    - {k[:100]}")
print(f"  HTML: {awal:,} -> {len(s):,} karakter")
