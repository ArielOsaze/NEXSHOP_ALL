import struct, zlib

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

path = r'C:\Users\ariel\Documents\NexShop 1.2\tmp\PROD-FIX-666.png'
w, h, kanal, baris = baca_png(path)
print(f'  UKURAN: {w}x{h} piksel')
print()

def px(x, y):
    b = baris[y]
    i = x * kanal
    return (b[i], b[i+1], b[i+2]) if kanal >= 3 else (b[i], b[i], b[i])

# 1. Cari KOTAK DIALOG: warna latar dialog ~(15,15,15) atau (24,24,24)
#    Latar halaman login = gradasi gelap. Dialog = warna solid + tepi.
print('  ═══ 1. APAKAH DIALOG MENYENTUH TEPI ATAS LAYAR? ═══')
# Pindai kolom tengah: cari baris pertama yang punya konten dialog (warna terang/teks)
tengah = w // 2
for y in range(0, min(120, h)):
    c = px(tengah, y)
    if sum(c) / 3 > 40:
        print(f'     konten pertama di kolom tengah: y={y}  warna rgb{c}')
        break
else:
    print(f'     tidak ada konten terang di 120 baris pertama kolom tengah')

# 2. Cari batas atas & bawah kotak dialog dengan mendeteksi perubahan warna besar
print()
print('  ═══ 2. BATAS ATAS & BAWAH KOTAK DIALOG ═══')
# Kolom di dalam dialog (kiri dialog + 60px). Dialog 666px: kiri=77, jadi x=137
x_uji = 137
perubahan = []
prev = px(x_uji, 0)
for y in range(1, h):
    c = px(x_uji, y)
    if abs(c[0]-prev[0]) > 10 or abs(c[1]-prev[1]) > 10 or abs(c[2]-prev[2]) > 10:
        perubahan.append((y, prev, c))
    prev = c
print(f'     kolom x={x_uji}: {len(perubahan)} perubahan warna')
for (y, a, b) in perubahan[:10]:
    print(f'        y={y}: {a} -> {b}')

# 3. Cari tepi kiri & kanan dialog di baris tengah
print()
print('  ═══ 3. TEPI KIRI & KANAN DIALOG (baris tengah) ═══')
y_tengah = h // 2
# Latar login = gelap. Cari transisi ke warna dialog yang solid
kiri, kanan = None, None
for x in range(w):
    c = px(x, y_tengah)
    if sum(c) / 3 > 16:      # lebih terang dari latar
        kiri = x
        break
for x in range(w - 1, -1, -1):
    c = px(x, y_tengah)
    if sum(c) / 3 > 16:
        kanan = x
        break
print(f'     baris y={y_tengah}: kiri={kiri}  kanan={kanan}')
if kiri is not None and kanan is not None:
    print(f'     lebar konten = {kanan - kiri + 1}px')
    print(f'     jarak kiri = {kiri}px   jarak kanan = {w - kanan - 1}px')
    print(f'     -> {"✅ SEIMBANG (di tengah)" if abs(kiri - (w - kanan - 1)) < 25 else "❌ TIDAK SEIMBANG"}')

# 4. Cari judul: baris yang punya banyak piksel terang (teks putih)
print()
print('  ═══ 4. BLOK TEKS (untuk cek judul utuh) ═══')
barisTeks = []
for y in range(0, h):
    terang = 0
    xAwal, xAkhir = None, None
    for x in range(0, w, 2):
        c = px(x, y)
        if sum(c) / 3 > 140:
            terang += 1
            if xAwal is None: xAwal = x
            xAkhir = x
    if terang > 2:
        barisTeks.append((y, terang, xAwal, xAkhir))
blok = []
for b in barisTeks:
    if blok and b[0] - blok[-1][-1][0] <= 5:
        blok[-1].append(b)
    else:
        blok.append([b])
print(f'     {len(blok)} blok teks:')
for i, g in enumerate(blok[:10]):
    y0, y1 = g[0][0], g[-1][0]
    xMin = min(x[2] for x in g)
    xMax = max(x[3] for x in g)
    print(f'        blok {i+1}: y={y0}-{y1}  x={xMin}-{xMax}  tinggi={y1-y0+1}px')
