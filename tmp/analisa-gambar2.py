import struct, zlib, os

def baca_png(path):
    d = open(path, 'rb').read()
    w, h = struct.unpack('>II', d[16:24])
    pos, idat = 8, b''
    while pos < len(d):
        ln = struct.unpack('>I', d[pos:pos+4])[0]
        tipe = d[pos+4:pos+8]
        if tipe == b'IDAT':
            idat += d[pos+8:pos+8+ln]
        pos += 12 + ln
    raw = zlib.decompress(idat)
    bitdepth, ctype = d[24], d[25]
    kanal = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}[ctype]
    bpp = kanal * (bitdepth // 8)
    stride = w * bpp
    baris, prev = [], bytearray(stride)
    off = 0
    for y in range(h):
        f = raw[off]; off += 1
        cur = bytearray(raw[off:off+stride]); off += stride
        for i in range(stride):
            a = cur[i-bpp] if i >= bpp else 0
            b = prev[i]
            c = prev[i-bpp] if i >= bpp else 0
            if f == 1: cur[i] = (cur[i] + a) & 255
            elif f == 2: cur[i] = (cur[i] + b) & 255
            elif f == 3: cur[i] = (cur[i] + (a+b)//2) & 255
            elif f == 4:
                p = a+b-c
                pa, pb, pc = abs(p-a), abs(p-b), abs(p-c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                cur[i] = (cur[i] + pr) & 255
        baris.append(bytes(cur)); prev = cur
    return w, h, kanal, baris

# Gambar 2 = tangkapan layar PENUH dashboard admin
path = r'C:\Users\ariel\AppData\Roaming\Hermes\composer-images\image_d3a692.png'
w, h, kanal, baris = baca_png(path)
print(f'  GAMBAR 2: {w}x{h} piksel')
print()

def px(x, y):
    b = baris[y]
    i = x * kanal
    return (b[i], b[i+1], b[i+2]) if kanal >= 3 else (b[i], b[i], b[i])

# 1. Apakah konten MENEMPEL ke tepi kanan? (tanda terpotong)
print('  ═══ 1. APAKAH ADA KONTEN DI TEPI KANAN? ═══')
menempel = []
for y in range(0, h, 5):
    # Pindai 12 piksel terakhir dari kanan
    adaTerang = False
    for x in range(w - 12, w):
        c = px(x, y)
        if sum(c) / 3 > 45:      # lebih terang dari latar gelap
            adaTerang = True
            break
    if adaTerang:
        menempel.append(y)
print(f'     baris yang ada konten di 12px terakhir: {len(menempel)}')
if menempel:
    # Kelompokkan jadi blok
    blok = []
    for y in menempel:
        if blok and y - blok[-1][-1] <= 10:
            blok[-1].append(y)
        else:
            blok.append([y])
    print(f'     jadi {len(blok)} blok:')
    for i, g in enumerate(blok[:8]):
        print(f'       blok {i+1}: y={g[0]}-{g[-1]}  ({len(g)} baris)')
        # Warna di tepi
        c = px(w - 3, g[len(g)//2])
        print(f'          warna di tepi kanan: rgb{c}')

# 2. Apakah konten menempel ke tepi KIRI juga?
print()
print('  ═══ 2. KONTEN DI TEPI KIRI ═══')
kiri = []
for y in range(0, h, 5):
    for x in range(0, 12):
        c = px(x, y)
        if sum(c) / 3 > 45:
            kiri.append(y)
            break
print(f'     baris yang ada konten di 12px pertama: {len(kiri)}')

# 3. Deteksi "kartu" putih/terang di tengah kanan (panel SYNC TERAKHIR)
print()
print('  ═══ 3. CARI PANEL TERANG DI KANAN (kandidat SYNC TERAKHIR) ═══')
# Cari warna latar kartu yang lebih terang dari body (body ~13,13,13; kartu ~24,24,24)
for y in range(0, h, 3):
    segmen = []
    x = w // 2
    while x < w:
        c = px(x, y)
        terang = sum(c) / 3 > 20
        if terang:
            x0 = x
            while x < w and sum(px(x, y)) / 3 > 20:
                x += 1
            segmen.append((x0, x - 1))
        x += 1
    if segmen:
        for (a, b) in segmen:
            if b - a > 200 and b > w - 60:      # segmen panjang yang menempel ke kanan
                print(f'       y={y}: segmen x={a}..{b} (lebar {b-a+1}px)  -> MENEMPEL TEPI KANAN')
                break

# 4. Pindai baris tertentu untuk melihat struktur
print()
print('  ═══ 4. STRUKTUR DI BEBERAPA BARIS (warna berubah) ═══')
for y in [120, 300, 500, 700, 850, 950]:
    if y >= h: continue
    perubahan = []
    prev = px(0, y)
    for x in range(1, w):
        c = px(x, y)
        if abs(c[0]-prev[0]) > 8 or abs(c[1]-prev[1]) > 8 or abs(c[2]-prev[2]) > 8:
            perubahan.append((x, prev, c))
        prev = c
    print(f'     y={y}: {len(perubahan)} perubahan warna')
    for (x, a, b) in perubahan[:6]:
        print(f'        x={x}: {a} -> {b}')
