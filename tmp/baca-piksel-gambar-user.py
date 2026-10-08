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
    r'C:\Users\ariel\AppData\Roaming\Hermes\composer-images\7F863BFB-D811-4A46-B48C-723CAD2DD72E_e4fba2.png',
    r'C:\Users\ariel\AppData\Roaming\Hermes\composer-images\image_d3a692.png',
    r'C:\Users\ariel\AppData\Roaming\Hermes\composer-images\189196EE-D33A-4F8E-896B-FCBDCF5C7D1B_08e68c.png'
]

for path in GAMBAR:
    nama = os.path.basename(path)[:30]
    try:
        w, h, kanal, baris = baca_png(path)
        print(f'  {nama}: {w}x{h} piksel, {kanal} kanal')

        def px(x, y):
            b = baris[y]
            i = x * kanal
            if kanal >= 3:
                return (b[i], b[i+1], b[i+2])
            return (b[i], b[i], b[i])

        # Pindai baris tengah: cari batas antara "sidebar gelap" dan "dialog"
        y = h // 2
        warna = []
        for x in range(0, w, max(1, w // 40)):
            warna.append((x, px(x, y)))
        print(f'     baris tengah (y={y}):')
        for x, c in warna[:14]:
            print(f'       x={x:4d}  rgb{c}')
    except Exception as e:
        print(f'  {nama}: GAGAL - {e}')
    print()
