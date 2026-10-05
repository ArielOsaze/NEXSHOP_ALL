"""Tambahkan kelas pada elemen yang warnanya di-hardcode gelap di
inline-styles.css, supaya bisa ditimpa dari portal-reseller-ui.css.

KENAPA HARUS BEGINI
-------------------
inline-styles.css dibuat dari 177 atribut style= yang dikonversi agar lolos
CSP (style-src-attr 'none'). Karena itu namanya hash, berkas itu TIDAK BOLEH
diubah sembarangan — hash-nya terdaftar di CSP nginx dan sudah menyentuh
batas 4096 byte.

Tapi SEMUA elemen itu punya atribut class, dan kelas bisa kita gayai dari
berkas CSS kita sendiri. Jadi: beri kelas yang tepat, lalu warnanya ditimpa
di portal-reseller-ui.css. Tidak perlu menyentuh CSP sama sekali.
"""
import re

p = 'portal-reseller.html'
s = open(p, encoding='utf-8').read()
awal = len(s)

# hash -> kelas yang ditambahkan, dan tag yang berlaku
PETA = {
    # Semua kolom isian pendaftaran (email, password, nama, WA, NIK, toko, catatan)
    's366a3e19b27d65': ('form-control', {'input', 'textarea'}),
    # Pilihan omzet bulanan
    's562c5b18e8fe04': ('form-control', {'select'}),
    # Kolom kode 2FA
    's4f4f7f6fe122a9': ('form-control', {'input'}),
    # Tombol verifikasi 2FA
    's2011cd47c9f282': ('tv-auth-primary', {'button'}),
    # Tombol kembali ke login (dari 2FA)
    's8aa9d14f1a601d': ('tv-auth-secondary', {'button'}),
    # Judul "Verifikasi 2FA"
    's01664af0749b9f': ('tv-auth-subtitle', {'h3'}),
    # Label "Member Code"
    'sca33e64018152d': ('tv-widget-member-label', {'span'}),
    # Teks "Pendaftaran kemitraan Anda ..." (status menunggu)
    'sbe0deb3f9b02a8': ('tv-pending-text', {'div'}),
    # Tab masuk / daftar
    's6127fc805b9a59': ('tv-auth-tab', {'button'}),
    'sc07d4979c47463': ('tv-auth-tab', {'button'}),
}

jumlah = 0
for hash_, (kelas, tag_sah) in PETA.items():
    pola = re.compile(r'<(\w+)([^>]*?)data-csp-style="' + re.escape(hash_) + r'"([^>]*?)>')

    def tambah(m):
        global jumlah
        tag, sblm, stlh = m.group(1), m.group(2), m.group(3)
        if tag not in tag_sah:
            return m.group(0)
        seluruh = sblm + stlh
        ada = re.search(r'class="([^"]*)"', seluruh)
        if ada:
            if kelas in ada.group(1).split():
                return m.group(0)
            baru = f'class="{ada.group(1)} {kelas}"'
            if ada.group(1) in sblm:
                sblm = sblm.replace(f'class="{ada.group(1)}"', baru, 1)
            else:
                stlh = stlh.replace(f'class="{ada.group(1)}"', baru, 1)
        else:
            # Belum ada kelas sama sekali -> sisipkan sebelum data-csp-style
            sblm = sblm.rstrip() + f' class="{kelas}"'
        jumlah += 1
        return f'<{tag}{sblm}data-csp-style="{hash_}"{stlh}>'

    s = pola.sub(tambah, s)

open(p, 'w', encoding='utf-8').write(s)
print(f"  kelas ditambahkan pada {jumlah} elemen")
print(f"  HTML: {awal:,} -> {len(s):,} karakter")
