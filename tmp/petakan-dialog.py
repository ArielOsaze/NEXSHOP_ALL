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

GAMBAR = [
    (r'C:\Users\ariel\AppData\Roaming\Hermes\composer-images\7F863BFB-D811-4A46-B48C-723CAD2DD72E_e4fba2.png', 'GAMBAR 1'),
    (r'C:\Users\ariel\AppData\Roaming\Hermes\composer-images\image_d3a692.png', 'GAMBAR 2 (penuh)'),
    (r'C:\Users\ariel\AppData\Roaming\Hermes\composer-images\189196EE-D33A-4F8E-896B-FCBDCF5C7D1B_08e68c.png', 'GAMBAR 3'),
]

for path, label in GAMBAR:
    print('=' * 70)
    print(f'  {label}')
    try:
        w, h, kanal, baris = baca_png(path)
        print(f'  ukuran: {w}x{h} piksel')
        print()

        def px(x, y):
            b = baris[y]
            i = x * kanal
            if kanal >= 3:
                return (b[i], b[i+1], b[i+2])
            return (b[i], b[i], b[i])

        # 1. Cari TEKS TERANG (kecerahan > 150) -- ini teks putih
        barisAdaTeks = []
        for y in range(0, h, 2):
            terang = 0
            xAwal, xAkhir = None, None
            for x in range(0, w, 2):
                c = px(x, y)
                if sum(c) / 3 > 150:
                    terang += 1
                    if xAwal is None: xAwal = x
                    xAkhir = x
            if terang > 3:
                barisAdaTeks.append((y, terang, xAwal, xAkhir))

        print(f'  1. BARIS YANG ADA TEKS TERANG: {len(barisAdaTeks)}')
        # Kelompokkan baris berurutan jadi blok
        blok = []
        for b in barisAdaTeks:
            if blok and b[0] - blok[-1][-1][0] <= 6:
                blok[-1].append(b)
            else:
                blok.append([b])
        print(f'     jadi {len(blok)} blok teks:')
        for i, g in enumerate(blok[:12]):
            y0, y1 = g[0][0], g[-1][0]
            xMin = min(x[2] for x in g)
            xMax = max(x[3] for x in g)
            jml = sum(x[1] for x in g)
            print(f'       blok {i+1}: y={y0}-{y1}  x={xMin}-{xMax}  ({jml} piksel terang)')

        # 2. Cari latar DIALOG: warna sekitar (15,15,15) sementara dashboard (13,13,13)
        print()
        print(f'  2. WARNA LATAR YANG MUNCUL (sampling tiap 20 px):')
        hitung = {}
        for y in range(0, h, 20):
            for x in range(0, w, 20):
                c = px(x, y)
                kunci = f'rgb{c}'
                hitung[kunci] = hitung.get(kunci, 0) + 1
        for k, v in sorted(hitung.items(), key=lambda x: -x[1])[:8]:
            print(f'       {v:5d}x  {k}')

    except Exception as e:
        print(f'  GAGAL - {e}')
    print()
