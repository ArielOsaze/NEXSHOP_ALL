"""
BACA PIKSEl SUNGGUHAN UNTUK MEMBUKTIKAN KONTRAS
=================================================

DUA ALAT UKUR BERTENTANGAN:
  - Perhitungan kode : kontras 1,98:1 (di bawah standar)
  - Pembacaan mata   : "terbaca"

Penyebab perbedaan sudah ditemukan: latar TEMBUS PANDANG.
  Tombol "Lanjut ke Verifikasi" : teks rgb(58,36,8) di atas tombol
                                  rgb(232,163,61) -- GELAP di ATAS TERANG
  Label "Data Diri"             : latar rgba(232,163,61,0.07) -- amber 7%,
                                  jadi latar sebenarnya nyaris hitam

Perhitungan kode salah karena menganggap latar tembus pandang sebagai
warna penuh. Cara membuktikan yang benar: BACA PIKSEl dari screenshot.
Piksel sudah memperhitungkan SEMUA lapisan, termasuk yang tembus pandang.
"""

from PIL import Image


def luminansi(rgb):
    """Hitung luminansi relatif (standar WCAG)."""
    out = []
    for c in rgb[:3]:
        s = c / 255
        out.append(s / 12.92 if s <= 0.03928 else ((s + 0.055) / 1.055) ** 2.4)
    return 0.2126 * out[0] + 0.7152 * out[1] + 0.0722 * out[2]


def kontras(a, b):
    la, lb = luminansi(a), luminansi(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)


def baca(jalur):
    """Baca screenshot, pisahkan warna teks dari warna latar."""
    im = Image.open(jalur).convert("RGB")
    w, h = im.size
    piksel = list(im.getdata())

    hitung = {}
    for p in piksel:
        hitung[p] = hitung.get(p, 0) + 1

    urut = sorted(hitung.items(), key=lambda x: -x[1])
    latar = urut[0][0]

    terbaik = None
    for warna, jumlah in urut[:60]:
        if jumlah < 8:
            continue
        k = kontras(warna, latar)
        if terbaik is None or k > terbaik[1]:
            terbaik = (warna, k, jumlah)

    return {
        "ukuran": f"{w}x{h}",
        "latar": latar,
        "jumlahLatar": urut[0][1],
        "teks": terbaik[0] if terbaik else None,
        "kontras": terbaik[1] if terbaik else 0,
        "jumlahTeks": terbaik[2] if terbaik else 0,
        "warnaUtama": urut[:6],
    }


if __name__ == "__main__":
    print()
    print("  === BUKTI PIKSEl: KONTRAS SUNGGUHAN ===")
    print()

    for nama, jalur in [
        ("TOMBOL 'Lanjut ke Verifikasi'", "tmp/BUKTI-lanjut.png"),
        ("LABEL 'Data Diri'", "tmp/BUKTI-dataDiri.png"),
    ]:
        try:
            d = baca(jalur)
        except FileNotFoundError:
            print(f"  ! {jalur} tidak ada")
            continue

        print(f"  -- {nama} --")
        print(f"     ukuran gambar : {d['ukuran']}")
        print(f"     warna latar   : {d['latar']}  ({d['jumlahLatar']} piksel)")
        print(f"     warna teks    : {d['teks']}  ({d['jumlahTeks']} piksel)")
        print(f"     KONTRAS       : {d['kontras']:.2f}:1")

        ambang = 4.5
        if d["kontras"] >= ambang:
            print(f"     OK MEMENUHI standar (min {ambang}:1)")
        elif d["kontras"] >= 3.0:
            print(f"     CUKUP untuk teks besar (min 3:1), kurang untuk teks kecil")
        else:
            print(f"     KURANG dari standar (min {ambang}:1)")

        print(f"     warna terbanyak: {', '.join(str(w) for w, n in d['warnaUtama'][:4])}")
        print()

    print("  Catatan: piksel sudah memperhitungkan latar tembus pandang,")
    print("  jadi angka ini yang dipakai -- bukan perhitungan kode.")
    print()
