"""Petakan kelas HTML -> hash data-csp-style, dan tandai mana yang bermasalah.

Tujuan: karena SEMUA elemen punya atribut class, warna gelap hardcoded di
inline-styles.css bisa ditimpa lewat kelas di CSS kita sendiri — tanpa perlu
menyentuh berkas ber-hash CSP.
"""
import re

html = open('portal-reseller.html', encoding='utf-8').read()
css = open('inline-styles.css', encoding='utf-8').read()

aturan = {}
for m in re.finditer(r'\[data-csp-style="([^"]+)"\]\s*\{([^}]*)\}', css):
    aturan[m.group(1)] = m.group(2).strip()

dipakai = {}
for m in re.finditer(r'<(\w+)([^>]*?)data-csp-style="([^"]+)"([^>]*?)>', html):
    tag, sblm, h, stlh = m.groups()
    kelas = re.search(r'class="([^"]*)"', sblm + stlh)
    k = kelas.group(1).strip() if kelas else None
    if k:
        dipakai.setdefault(k, set()).add(h)

POLA_TEKS = re.compile(
    r'(?<!-)color:\s*(#fff|#ffffff|#f8fafc|#e2e8f0|#cbd5e1|#94a3b8|#e5e7eb|#f1f5f9|white|rgba\(255)',
    re.I)
POLA_LATAR = re.compile(
    r'background[^:]*:\s*(rgba\(9,\s*14|rgba\(15,\s*23|#0[0-9a-f]{5}|#1[0-9a-f]{5})',
    re.I)
POLA_UNGU = re.compile(r'violet|#6366f1|#8b5cf6|#a855f7', re.I)

def masalah(isi):
    m = []
    if POLA_TEKS.search(isi): m.append('teks')
    if POLA_LATAR.search(isi): m.append('latar')
    if POLA_UNGU.search(isi): m.append('ungu')
    return m

print("  KELAS -> hash, dengan jenis masalahnya\n")
kumpulan = {}
for k, hs in dipakai.items():
    jenis = set()
    for h in hs:
        for j in masalah(aturan.get(h, '')):
            jenis.add(j)
    if jenis:
        kumpulan[k] = (len(hs), jenis)

for k, (n, jenis) in sorted(kumpulan.items(), key=lambda x: -x[1][0]):
    print(f"  {k[:52]:54} {n} hash  [{','.join(sorted(jenis))}]")

print(f"\n  TOTAL kelas bermasalah: {len(kumpulan)}")
print(f"  TOTAL hash bermasalah : {sum(n for n, _ in kumpulan.values())}")
