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
    (r'C:\Users\ariel\AppData\Roaming\Hermes\composer-images\7F863BFB-D811-4A46-B48C-723CAD2DD72E_e4fba2.png', 'gambar 1'),
    (r'C:\Users\ariel\AppData\Roaming\Hermes\composer-images\image_d3a692.png', 'gambar 2'),
    (r'C:\Users\ariel\AppData\Roaming\Hermes\composer-images\189196EE-D33A-4F8E-896B-FCBDCF5C7D1B_08e68c.png', 'gambar 3'),
]

for path, label in GAMBAR:
    print('=' * 68)
    try:
        w, h, kanal, baris = baca_png(path)
        print(f'  {label}: {w}x{h} piksel')

        def px(x, y):
            b = baris[y]
            i = x * kanal
            if kanal >= 3:
                return (b[i], b[i+1], b[i+2])
            return (b[i], b[i], b[i])

        def terang(c):
            return sum(c) / 3

        # Cari baris yang paling banyak berisi warna "dialog" (terang, bukan latar gelap)
        # Latar dashboard sekitar (13,13,13). Dialog sekitar (15,15,15) atau lebih terang.
        # Cari di beberapa baris, cari transisi kiri->kanan
        for y_uji in [h // 4, h // 2, (3 * h) // 4]:
            if y_uji >= h:
                continue
            # Pindai dari kiri: cari x pertama yang warnanya BEDA dari latar (13,13,13)
            latar = px(2, y_uji)
            x_mulai = None
            for x in range(w):
                c = px(x, y_uji)
                if abs(c[0] - latar[0]) > 3 or abs(c[1] - latar[1]) > 3 or abs(c[2] - latar[2]) > 3:
                    x_mulai = x
                    break
            # Pindai dari kanan
            latarK = px(w - 3, y_uji)
            x_akhir = None
            for x in range(w - 1, -1, -1):
                c = px(x, y_uji)
                if abs(c[0] - latarK[0]) > 3 or abs(c[1] - latarK[1]) > 3 or abs(c[2] - latarK[2]) > 3:
                    x_akhir = x
                    break
            print(f'     baris y={y_uji:4d}:  latar kiri rgb{latar}  latar kanan rgb{latarK}')
            if x_mulai is not None:
                print(f'        konten mulai x={x_mulai}, berakhir x={x_akhir}')
                print(f'        -> lebar konten {x_akhir - x_mulai}px, jarak kiri {x_mulai}px, jarak kanan {w - x_akhir}px')
            else:
                print(f'        (baris ini rata seluruhnya)')
    except Exception as e:
        print(f'  GAGAL - {e}')
    print()
