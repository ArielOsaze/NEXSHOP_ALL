
from PIL import Image
from collections import Counter
im = Image.open("tmp/BUKTI-piksel.png").convert("RGB")
print(f"  gambar: {im.width}x{im.height}")
kotak = [{"nama":"hero-media","x":139,"y":328,"w":739,"h":370,"adaImg":true,"natural":"1440x810","complete":true,"src":"/images/oneesports-home.webp"},{"nama":"sidebar-1","x":927,"y":357,"w":88,"h":50,"adaImg":true,"natural":"1440x810","complete":true,"src":"/images/esportsid-news.webp"},{"nama":"sidebar-2","x":927,"y":450,"w":88,"h":50,"adaImg":true,"natural":"1440x810","complete":true,"src":"/images/ggwp-esports.webp"},{"nama":"sidebar-3","x":927,"y":562,"w":88,"h":50,"adaImg":true,"natural":"1440x810","complete":true,"src":"/images/duniaku-esports.webp"},{"nama":"sidebar-4","x":927,"y":675,"w":88,"h":50,"adaImg":true,"natural":"1440x810","complete":true,"src":"/images/esportsid-home.webp"}]
for k in kotak:
    x1 = max(0, k["x"] + 4); y1 = max(0, k["y"] + 4)
    x2 = min(im.width, k["x"] + k["w"] - 4); y2 = min(im.height, k["y"] + k["h"] - 4)
    if x2 <= x1 or y2 <= y1:
        print(f"  {k['nama']}: di luar gambar")
        continue
    px = [im.getpixel((x, y)) for y in range(y1, y2, 2) for x in range(x1, x2, 2)]
    hitung = Counter(px)
    unik = len(hitung)
    utama, jml = hitung.most_common(1)[0]
    rasio = jml / len(px)
    status = "GAMBAR TAMPIL" if unik > 60 and rasio < 0.55 else "KOSONG/SERAGAM"
    print(f"  {k['nama']:12} {len(px):5} titik, {unik:4} warna unik, warna utama {rasio*100:.0f}%  -> {status}")
