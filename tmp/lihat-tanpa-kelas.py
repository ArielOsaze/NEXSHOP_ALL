"""Tampilkan elemen bermasalah TANPA kelas, beserta konteksnya.

Elemen-elemen ini perlu DIBERI kelas dulu supaya bisa digayai dari CSS
kita sendiri — karena warnanya di-hardcode di inline-styles.css yang
dikunci hash CSP dan tidak boleh diubah langsung.
"""
import re

html = open('portal-reseller.html', encoding='utf-8').read()
css = open('inline-styles.css', encoding='utf-8').read()

aturan = {}
for m in re.finditer(r'\[data-csp-style="([^"]+)"\]\s*\{([^}]*)\}', css):
    aturan[m.group(1)] = m.group(2).strip()

POLA_TEKS = re.compile(
    r'(?<!-)color:\s*(#fff|#ffffff|#f8fafc|#e2e8f0|#cbd5e1|#94a3b8|#e5e7eb|#f1f5f9|white|rgba\(255)',
    re.I)
POLA_LATAR = re.compile(
    r'background[^:]*:\s*(rgba\(9,\s*14|rgba\(15,\s*23|#0[0-9a-f]{5}|#1[0-9a-f]{5})',
    re.I)
POLA_UNGU = re.compile(r'violet|#6366f1|#8b5cf6|#a855f7', re.I)

tanpa_kelas = []
for m in re.finditer(r'<(\w+)([^>]*?)data-csp-style="([^"]+)"([^>]*?)>', html):
    tag, sblm, h, stlh = m.groups()
    isi = aturan.get(h, '')
    jenis = []
    if POLA_TEKS.search(isi): jenis.append('teks')
    if POLA_LATAR.search(isi): jenis.append('latar')
    if POLA_UNGU.search(isi): jenis.append('ungu')
    if not jenis:
        continue
    kelas = re.search(r'class="([^"]*)"', sblm + stlh)
    if kelas:
        continue
    # Ambil konteks: 160 char sebelum + tag + 90 char sesudah
    i = m.start()
    konteks = re.sub(r'\s+', ' ', html[max(0, i - 150):i + 90])
    tanpa_kelas.append((h, tag, jenis, isi[:58], konteks[-190:]))

print(f"  elemen tanpa kelas: {len(tanpa_kelas)}\n")
for h, tag, jenis, isi, konteks in tanpa_kelas:
    print(f"  <{tag}> [{','.join(jenis)}] {h}")
    print(f"     css: {isi}")
    print(f"     ctx: ...{konteks}")
    print()
