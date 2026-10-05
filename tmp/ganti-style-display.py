"""Ganti semua `X.style.display = "Y"` di portal-reseller.html dengan
prTampil/prSembunyi, karena penulisan gaya inline DIBLOKIR CSP
(style-src-attr 'none') dan diam-diam tidak bekerja.

Pola yang diganti:
    X.style.display = "flex"        -> prTampil(X, "flex")
    X.style.display = "block"       -> prTampil(X)
    X.style.display = "none"        -> prSembunyi(X)
    X.style.display = ""            -> prTampil(X)
    X.style.display = a ? "b" : "n" -> prAtur(X, a, "b")
"""
import re

p = 'nexshop-frontend/portal-reseller.html'
s = open(p, encoding='utf-8').read()
awal = len(s)

# ── 1. Bentuk ternari: X.style.display = KONDISI ? "A" : "B" ──
POLA_TERNARI = re.compile(
    r'([\w$.\[\]]+)\.style\.display\s*=\s*([^;?]+?)\s*\?\s*"(\w+)"\s*:\s*"(\w+)"\s*;'
)
def ganti_ternari(m):
    target, kondisi, ya, tidak = m.groups()
    kondisi = kondisi.strip()
    if ya == "none":
        return f'prAtur({target}, !({kondisi}), "{tidak}");'
    return f'prAtur({target}, {kondisi}, "{ya}");'
s, n1 = POLA_TERNARI.subn(ganti_ternari, s)

# ── 2. Bentuk sederhana: X.style.display = "Y" ──
POLA_SEDERHANA = re.compile(
    r'([\w$.\[\]]+)\.style\.display\s*=\s*"(\w*)"\s*;'
)
def ganti_sederhana(m):
    target, nilai = m.groups()
    if nilai == "none":
        return f'prSembunyi({target});'
    if nilai in ("", "block"):
        return f'prTampil({target});'
    return f'prTampil({target}, "{nilai}");'
s, n2 = POLA_SEDERHANA.subn(ganti_sederhana, s)

# ── 3. Bentuk sisa dengan variabel (mis. el.style.display = nilai) ──
POLA_SISA = re.compile(r'([\w$.\[\]]+)\.style\.display\s*=\s*([^;]+);')
sisa = POLA_SISA.findall(s)
for target, nilai in sisa:
    print(f"  SISA (perlu diperiksa manual): {target}.style.display = {nilai.strip()[:60]}")

open(p, 'w', encoding='utf-8').write(s)
print(f"\n  ternari diganti : {n1}")
print(f"  sederhana       : {n2}")
print(f"  total           : {n1 + n2}")
print(f"  HTML: {awal:,} -> {len(s):,} karakter")
