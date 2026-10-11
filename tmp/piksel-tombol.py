"""
BACA PIKSEl SUNGGUHAN: KONTRAS TOMBOL DI HALAMAN LOKAL
=======================================================

DUA ALAT UKUR BERTENTANGAN LAGI:
  - Perhitungan kode : tombol "Masuk ke Konsol Distributor" 2,16:1,
                       tombol "Lanjut ke Verifikasi" 2,16:1  (di bawah standar)
  - Pengamatan mata  : tombol terlihat jelas dan mudah dibaca

Pada sesi sebelumnya hal yang sama terjadi, dan pembacaan PIKSEl
membuktikan perhitungan kode yang SALAH (tombol sebenarnya 8,28:1).

Sebabnya: CSS memakai -webkit-text-fill-color, yang MENIMPA properti
`color` untuk pewarnaan teks. Alat ukur yang membaca `color` saja akan
mendapat nilai yang tidak dipakai.

Karena itu pembuktian dilakukan dengan membaca piksel gambar sungguhan:
  1. Ambil gambar halaman
  2. Cari kotak tombolnya
  3. Baca warna piksel tengah (latar) dan warna piksel huruf (teks)
  4. Hitung kontras sesungguhnya
"""

import subprocess, json, os
from PIL import Image

LOKAL = "http://localhost:8899/portal-reseller.html"

# Skrip pengambil gambar + posisi tombol
JS = """
(async () => {
    const hasil = { tombol: [] };

    const ambil = (cari) => {
        for (const el of document.querySelectorAll("button, a")) {
            const t = (el.textContent || "").trim().toLowerCase();
            if (t.includes(cari)) {
                const r = el.getBoundingClientRect();
                if (r.width > 40 && r.height > 20) {
                    return { teks: (el.textContent || "").trim(), x: r.left, y: r.top, w: r.width, h: r.height,
                             warna: getComputedStyle(el).color,
                             isi: getComputedStyle(el).webkitTextFillColor,
                             latar: getComputedStyle(el).backgroundColor };
                }
            }
        }
        return null;
    };

    // Buka tab daftar supaya tombol "Lanjut ke Verifikasi" muncul
    for (const el of document.querySelectorAll("button, a, [role='tab']")) {
        const t = (el.textContent || "").trim().toLowerCase();
        if (t.includes("daftar baru") || t.includes("kyc")) { el.click(); break; }
    }
    await new Promise(r => setTimeout(r, 1800));

    const a = ambil("lanjut ke verifikasi");
    if (a) hasil.tombol.push({ nama: "Lanjut ke Verifikasi", ...a });

    // Kembali ke tab masuk
    for (const el of document.querySelectorAll("button, a, [role='tab']")) {
        const t = (el.textContent || "").trim().toLowerCase();
        if (t.includes("masuk portal reseller")) { el.click(); break; }
    }
    await new Promise(r => setTimeout(r, 1500));

    const b = ambil("masuk ke konsol distributor");
    if (b) hasil.tombol.push({ nama: "Masuk ke Konsol Distributor", ...b });

    return hasil;
})()
"""

print("  ═══ BACA PIKSEl TOMBOL ═══\n")

# Jalankan lewat node + puppeteer untuk mendapat posisi tombol
skrip_node = """
const puppeteer = require("puppeteer-core");
(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new", args: ["--no-sandbox", "--hide-scrollbars"]
    });
    const p = await b.newPage();
    await p.setViewport({ width: 1440, height: 1000 });
    await p.goto("http://localhost:8899/portal-reseller.html", { waitUntil: "domcontentloaded", timeout: 30000 });
    await new Promise(r => setTimeout(r, 2000));

    const h = await p.evaluate(%s);

    // Gambar tab DAFTAR (setelah evaluasi, tab daftar terbuka)
    await new Promise(r => setTimeout(r, 500));
    await p.screenshot({ path: "tmp/PIKSEL-daftar.png" });

    // Pindah ke tab MASUK lalu gambar lagi
    await p.evaluate(() => {
        for (const el of document.querySelectorAll("button, a, [role='tab']")) {
            const t = (el.textContent || "").trim().toLowerCase();
            if (t.includes("masuk portal reseller")) { el.click(); return; }
        }
    });
    await new Promise(r => setTimeout(r, 1500));
    await p.screenshot({ path: "tmp/PIKSEL-masuk.png" });

    console.log(JSON.stringify(h));
    await b.close();
})();
""" % json.dumps(JS)

with open("tmp/_piksel.js", "w", encoding="utf-8") as f:
    f.write(skrip_node)

hasil = subprocess.run(["node", "tmp/_piksel.js"], capture_output=True, text=True, timeout=180)
baris = [b for b in hasil.stdout.strip().split("\n") if b.startswith("{")]
if not baris:
    print("  ❌ gagal:", hasil.stdout[-300:], hasil.stderr[-300:])
    raise SystemExit(1)

data = json.loads(baris[-1])

# Warna latar halaman (untuk teks non-tombol)
for t in data.get("tombol", []):
    print(f"  ── {t['nama']} ──")
    print(f"     posisi : x={t['x']:.0f} y={t['y']:.0f}  {t['w']:.0f}x{t['h']:.0f}")
    print(f"     color              : {t['warna']}")
    print(f"     -webkit-text-fill : {t['isi']}")
    print(f"     background         : {t['latar']}")

    # Pilih gambar yang sesuai
    nama_gambar = "tmp/PIKSEL-daftar.png" if "Lanjut" in t["nama"] else "tmp/PIKSEL-masuk.png"
    if not os.path.exists(nama_gambar):
        print(f"     (gambar {nama_gambar} tidak ada)\n")
        continue

    im = Image.open(nama_gambar).convert("RGB")
    skala = im.width / 1440.0

    x1 = int((t["x"] + 6) * skala)
    x2 = int((t["x"] + t["w"] - 6) * skala)
    y1 = int((t["y"] + 6) * skala)
    y2 = int((t["y"] + t["h"] - 6) * skala)

    if x2 <= x1 or y2 <= y1:
        print(f"     (kotak tombol di luar gambar)\n")
        continue

    # Baca semua piksel dalam tombol
    piksel = []
    for y in range(y1, y2):
        for x in range(x1, x2):
            piksel.append(im.getpixel((x, y)))

    # Warna terbanyak = latar tombol; warna paling berbeda = teks
    from collections import Counter
    hitung = Counter(piksel)
    latar, jumlah_latar = hitung.most_common(1)[0]

    # Cari warna teks: piksel yang paling jauh dari latar
    def jarak(a, b):
        return sum((a[i] - b[i]) ** 2 for i in range(3)) ** 0.5

    kandidat_teks = [(p, jarak(p, latar)) for p in hitung if hitung[p] > 2]
    kandidat_teks.sort(key=lambda x: -x[1])
    teks = kandidat_teks[0][0] if kandidat_teks else latar

    # Kontras
    def terang(c):
        def f(x):
            x /= 255
            return x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4
        return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])

    a, b2 = terang(latar), terang(teks)
    kontras = (max(a, b2) + 0.05) / (min(a, b2) + 0.05)

    print(f"     ── piksel sungguhan ({len(piksel)} titik) ──")
    print(f"     latar tombol : rgb{latar}  ({jumlah_latar} titik = {jumlah_latar/len(piksel)*100:.0f}%)")
    print(f"     warna teks   : rgb{teks}")
    print(f"     KONTRAS NYATA: {kontras:.2f}:1  {'✅ BAIK' if kontras >= 4.5 else '⚠️ rendah'}")
    print()
