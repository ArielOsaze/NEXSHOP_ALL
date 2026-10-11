"""
BACA PIKSEl TOMBOL DASHBOARD (SEBELUM PERBAIKAN)
=================================================

DUGAAN: CSS memakai variabel TERBALIK.
  --nx-accent      = #E8A33D  (amber)        -> seharusnya LATAR
  --nx-accent-ink  = #3A2408  (coklat gelap) -> seharusnya TEKS

Tapi aturan menulis:
  background: var(--nx-accent-ink)   <- coklat gelap jadi LATAR
  color:      #FFFFFF                <- putih jadi TEKS

Kalau dugaan benar, tombol dashboard akan terlihat:
  latar coklat gelap + teks putih  (bukan amber terang seperti di kartu portal)

Pembuktian: buka dashboard portal, ambil gambar, baca piksel tombolnya.
"""

import subprocess, json, os
from PIL import Image
from collections import Counter

JS = """
(async () => {
    const tombol = [];
    for (const el of document.querySelectorAll("button, .tv-btn-deposit-action, [class*='btn']")) {
        const r = el.getBoundingClientRect();
        const g = getComputedStyle(el);
        if (r.width < 80 || r.height < 24) continue;
        if (g.display === "none" || g.visibility === "hidden") continue;
        const t = (el.innerText || "").trim().replace(/\\s+/g, " ").slice(0, 40);
        if (!t) continue;
        tombol.push({
            teks: t,
            kelas: String(el.className || "").slice(0, 44),
            id: el.id || "",
            x: r.left, y: r.top, w: r.width, h: r.height,
            latarCSS: g.backgroundColor,
            warnaCSS: g.color,
            fillCSS: g.webkitTextFillColor
        });
    }
    return { tombol: tombol.slice(0, 24), tinggi: document.documentElement.scrollHeight };
})()
"""

skrip = """
const puppeteer = require("puppeteer-core");
(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new", args: ["--no-sandbox", "--hide-scrollbars"]
    });
    const p = await b.newPage();
    await p.setViewport({ width: 1440, height: 1200 });
    await p.goto("http://localhost:8899/portal-reseller.html", { waitUntil: "domcontentloaded", timeout: 30000 });
    await new Promise(r => setTimeout(r, 2500));

    // Buka bagian dashboard kalau ada
    await p.evaluate(() => {
        for (const el of document.querySelectorAll("button, a, [role='tab']")) {
            const t = (el.textContent || "").trim().toLowerCase();
            if (t.includes("dasbor") || t.includes("dashboard")) { el.click(); return; }
        }
    });
    await new Promise(r => setTimeout(r, 2500));

    const h = await p.evaluate(%s);
    await p.screenshot({ path: "tmp/PIKSEL-dashboard.png", fullPage: false });
    console.log(JSON.stringify(h));
    await b.close();
})();
""" % json.dumps(JS)

with open("tmp/_dash.js", "w", encoding="utf-8") as f:
    f.write(skrip)

r = subprocess.run(["node", "tmp/_dash.js"], capture_output=True, text=True, timeout=200)
baris = [x for x in r.stdout.strip().split("\n") if x.startswith("{")]
if not baris:
    print("  ❌ gagal:", r.stdout[-400:], r.stderr[-400:])
    raise SystemExit(1)

data = json.loads(baris[-1])
print(f"\n  ═══ TOMBOL DI HALAMAN PORTAL ═══")
print(f"  ditemukan {len(data['tombol'])} tombol, tinggi dokumen {data['tinggi']}px\n")

if not os.path.exists("tmp/PIKSEL-dashboard.png"):
    print("  ❌ gambar tidak ada")
    raise SystemExit(1)

im = Image.open("tmp/PIKSEL-dashboard.png").convert("RGB")
skala = im.width / 1440.0
print(f"  gambar: {im.width}x{im.height} (skala {skala:.2f})\n")

def terang(c):
    def f(x):
        x /= 255
        return x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])

for t in data["tombol"]:
    print(f"  ── \"{t['teks'][:38]}\"  <{t['kelas'][:34]}>")
    print(f"     CSS: latar {t['latarCSS']}  teks {t['warnaCSS']}  fill {t['fillCSS']}")

    x1 = int((t["x"] + 5) * skala); x2 = int((t["x"] + t["w"] - 5) * skala)
    y1 = int((t["y"] + 5) * skala); y2 = int((t["y"] + t["h"] - 5) * skala)

    if x2 <= x1 or y2 <= y1 or x1 < 0 or y1 < 0 or x2 > im.width or y2 > im.height:
        print(f"     (di luar gambar)\n")
        continue

    piksel = [im.getpixel((x, y)) for y in range(y1, y2) for x in range(x1, x2)]
    hitung = Counter(piksel)
    latar, n = hitung.most_common(1)[0]

    def jarak(a, b):
        return sum((a[i] - b[i]) ** 2 for i in range(3)) ** 0.5

    kand = [(p, jarak(p, latar)) for p in hitung if hitung[p] > 1]
    kand.sort(key=lambda z: -z[1])
    teks = kand[0][0] if kand else latar

    a, b2 = terang(latar), terang(teks)
    k = (max(a, b2) + 0.05) / (min(a, b2) + 0.05)

    print(f"     piksel: latar rgb{latar}  teks rgb{teks}")
    print(f"     KONTRAS: {k:.2f}:1  {'✅' if k >= 4.5 else '⚠️ rendah'}")
    print()
