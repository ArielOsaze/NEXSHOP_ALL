/*
  BUKTIKAN DENGAN PIKSEl: APAKAH GAMBAR HERO & SIDEBAR BENAR-BENAR TAMPIL?
  ═══════════════════════════════════════════════════════════════════════

  DUA SUMBER BERTENTANGAN:
    - Pengukuran kode (naturalWidth) : 18/18 gambar termuat
    - Gambar yang dikirim pemilik toko: gambar KOSONG (kotak abu + ikon)

  PELAJARAN SESI INI: kalau dua alat ukur bertentangan, JANGAN pilih yang
  lebih enak didengar -- BUKTIKAN dengan membaca piksel gambar sungguhan.

  Cara membuktikan:
    1. Buka halaman, gulir supaya lazy-load terpicu
    2. Catat posisi & ukuran elemen gambar hero + sidebar (dari DOM)
    3. Ambil gambar layar
    4. Baca piksel di dalam kotak gambar itu:
       - kalau isinya BERAGAM (banyak warna berbeda) -> gambar TAMPIL
       - kalau isinya SERAGAM (satu warna abu-abu) -> gambar KOSONG
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars", "--disable-http-cache", "--incognito"]
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 1200 });
    await page.setCacheEnabled(false);

    await page.goto("https://nexshop.cloud/berita", { waitUntil: "networkidle2", timeout: 50000 });
    await new Promise((r) => setTimeout(r, 4000));

    await page.evaluate(() => {
        document.querySelectorAll("button, a").forEach((el) => {
            const t = (el.textContent || "").trim().toLowerCase();
            if (["terima semua", "hanya esensial"].includes(t)) { try { el.click(); } catch (e) {} }
        });
    });
    await new Promise((r) => setTimeout(r, 1000));

    // Gulir supaya lazy load terpicu, lalu kembali ke atas
    await page.evaluate(async () => {
        for (let i = 0; i < 8; i++) { window.scrollBy(0, window.innerHeight); await new Promise((r) => setTimeout(r, 500)); }
        window.scrollTo(0, 0);
    });
    await new Promise((r) => setTimeout(r, 3000));

    // Catat posisi kotak gambar
    const kotak = await page.evaluate(() => {
        const hasil = [];

        const hero = document.querySelector(".hero-media");
        if (hero) {
            const r = hero.getBoundingClientRect();
            const im = hero.querySelector("img");
            hasil.push({
                nama: "hero-media",
                x: Math.round(r.left), y: Math.round(r.top),
                w: Math.round(r.width), h: Math.round(r.height),
                adaImg: !!im,
                natural: im ? im.naturalWidth + "x" + im.naturalHeight : "-",
                complete: im ? im.complete : false,
                src: im ? (im.getAttribute("src") || "").slice(0, 70) : "(tidak ada)"
            });
        }

        const sisi = [...document.querySelectorAll(".nws-side-item__media")].slice(0, 4);
        sisi.forEach((el, i) => {
            const r = el.getBoundingClientRect();
            const im = el.querySelector("img");
            hasil.push({
                nama: "sidebar-" + (i + 1),
                x: Math.round(r.left), y: Math.round(r.top),
                w: Math.round(r.width), h: Math.round(r.height),
                adaImg: !!im,
                natural: im ? im.naturalWidth + "x" + im.naturalHeight : "-",
                complete: im ? im.complete : false,
                src: im ? (im.getAttribute("src") || "").slice(0, 70) : "(tidak ada)"
            });
        });

        return hasil;
    });

    console.log(`\n  ═══ POSISI KOTAK GAMBAR (dari DOM) ═══\n`);
    kotak.forEach((k) => {
        console.log(`  ${k.nama.padEnd(12)} ${k.x},${k.y}  ${k.w}x${k.h}px`);
        console.log(`      adaImg=${k.adaImg}  natural=${k.natural}  complete=${k.complete}`);
        console.log(`      src=${k.src}`);
    });

    // Ambil gambar layar
    const jalur = "tmp/BUKTI-piksel.png";
    await page.screenshot({ path: jalur, fullPage: false });
    console.log(`\n  📷 ${jalur}`);

    await browser.close();

    // ── BACA PIKSEl ──
    console.log(`\n  ═══ PEMBACAAN PIKSEl ═══\n`);

    const { execSync } = require("child_process");

    // Pakai Python + PIL untuk baca piksel
    const skrip = `
from PIL import Image
from collections import Counter
im = Image.open("${jalur}").convert("RGB")
print(f"  gambar: {im.width}x{im.height}")
kotak = ${JSON.stringify(kotak)}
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
`;

    fs.writeFileSync("tmp/_baca_piksel.py", skrip, "utf8");

    try {
        const keluaran = execSync("python tmp/_baca_piksel.py", { encoding: "utf8", timeout: 60000 });
        console.log(keluaran);
    } catch (e) {
        console.log("  ❌ gagal baca piksel: " + e.message.slice(0, 100));
    }
})().catch((e) => console.log("  ❌ " + e.message));
