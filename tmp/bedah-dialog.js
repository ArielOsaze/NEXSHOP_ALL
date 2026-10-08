/*
  MENGAPA DIALOG TERLIHAT BERBEDA?

  Fakta yang sudah diukur:
    - Uji-ku (Chrome headless, CSS dashboard dimuat): dialog PUTIH
      rgb(255,255,255), judul 30px
    - Screenshot pemilik toko: dialog GELAP (15,15,15) dan teksnya terlihat
      terpotong di kiri ("rga jual 9 produk?", "ok dengan filter...")

  Hipotesis: SweetAlert2 v11 punya mode gelap OTOMATIS dari preferensi OS
  (prefers-color-scheme). Kalau benar, tampilan dialog BERGANTUNG SETELAN OS
  pengguna -- bukan tema aplikasi. Itu sendiri sebuah bug: aplikasi bertema
  gelap, tapi dialognya bisa putih hanya karena OS-nya terang.

  Uji ini:
    1. Periksa apakah JS SweetAlert2 menyebut prefers-color-scheme
    2. Pastikan emulasi preferensi OS BENAR-BENAR bekerja di halaman uji
    3. Ukur warna dialog di 4 kombinasi: OS terang/gelap x lebar desktop/mobile
    4. Periksa apakah JUDUL terpotong (scrollWidth > clientWidth) di mobile
*/

const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));
const puppeteer = require(path.join(ROOT, "node_modules", "puppeteer-core"));

const HTML = fs.readFileSync(path.join(ROOT, "nexshop-frontend/admin/dashboard.html"), "utf8");
const CSS_LOKAL = [...HTML.matchAll(/href="([^"]*\.css)[^"]*"/g)]
    .map((m) => m[1]).filter((h) => !/^https?:/.test(h))
    .map((h) => h.replace(/^\//, "").replace(/^\.\.\//, ""))
    .filter((v, i, a) => a.indexOf(v) === i);

const bacaCss = (rel) => {
    for (const k of [path.join(ROOT, "nexshop-frontend", rel), path.join(ROOT, "nexshop-frontend/admin", rel)]) {
        if (fs.existsSync(k)) return fs.readFileSync(k, "utf8");
    }
    return "";
};

(async () => {
    // ── 1. Apakah SweetAlert2 punya mode gelap otomatis? ──
    console.log("\n  ═══ 1. SUMBER SWEETALERT2 ═══");
    try {
        const res = await fetch("https://cdn.jsdelivr.net/npm/sweetalert2@11.26.25/dist/sweetalert2.all.min.js");
        const js = await res.text();
        console.log("    menyebut 'prefers-color-scheme' : " + (js.includes("prefers-color-scheme") ? "YA" : "tidak"));
        console.log("    menyebut 'color-scheme'         : " + (js.includes("color-scheme") ? "YA" : "tidak"));
        console.log("    menyebut 'swal2-dark'           : " + (js.includes("swal2-dark") ? "YA" : "tidak"));
        // Ambil potongan sekitar prefers-color-scheme
        const i = js.indexOf("prefers-color-scheme");
        if (i > 0) console.log("    konteks: ..." + js.slice(i - 90, i + 90).replace(/\s+/g, " ") + "...");
    } catch (e) {
        console.log("    (gagal ambil: " + e.message.slice(0, 60) + ")");
    }

    const cssGabung = CSS_LOKAL.map(bacaCss).join("\n");

    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox"]
    });
    try {
        console.log("\n  ═══ 2. WARNA DIALOG DI 4 KOMBINASI ═══");
        for (const os of ["light", "dark"]) {
            for (const layar of [{ w: 1440, h: 900, n: "desktop" }, { w: 390, h: 844, n: "mobile" }]) {
                const page = await browser.newPage();
                await page.setViewport({ width: layar.w, height: layar.h });
                await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: os }]);

                await page.setContent(`<!DOCTYPE html><html class="dark" data-theme="dark" data-bs-theme="dark">
                    <head><meta charset="utf-8"><style>${cssGabung}</style>
                    <script src="https://cdn.jsdelivr.net/npm/sweetalert2@11.26.25"></script>
                    </head><body class="dark"></body></html>`,
                    { waitUntil: "networkidle2", timeout: 60000 });
                await new Promise((r) => setTimeout(r, 1000));

                // Pastikan emulasi BENAR-BENAR bekerja
                const osTerbaca = await page.evaluate(() => window.matchMedia("(prefers-color-scheme: dark)").matches);

                await page.evaluate(() => {
                    Swal.fire({
                        title: "Hitung ulang harga jual 9 produk?",
                        html: `<div class="text-start small">Berlaku untuk <b>semua produk</b> yang cocok dengan filter sekarang, bukan cuma yang tampil di halaman ini.</div>`,
                        icon: "warning", showCancelButton: true,
                        confirmButtonText: "Hitung ulang harga jual", cancelButtonText: "Batal"
                    });
                });
                await new Promise((r) => setTimeout(r, 1500));

                const h = await page.evaluate(() => {
                    const pop = document.querySelector(".swal2-popup");
                    if (!pop) return { ada: false };
                    const c = getComputedStyle(pop);
                    const judul = document.querySelector(".swal2-title");
                    const isi = document.querySelector(".swal2-html-container");
                    const r = pop.getBoundingClientRect();
                    const m = (el) => el ? {
                        w: Math.round(el.getBoundingClientRect().width),
                        h: Math.round(el.getBoundingClientRect().height),
                        x: Math.round(el.getBoundingClientRect().x),
                        scrollW: el.scrollWidth, clientW: el.clientWidth,
                        scrollH: el.scrollHeight, clientH: el.clientHeight,
                        fs: getComputedStyle(el).fontSize
                    } : null;
                    return {
                        ada: true,
                        bg: c.backgroundColor, color: c.color,
                        popupW: Math.round(r.width), popupX: Math.round(r.x),
                        judul: m(judul), isi: m(isi)
                    };
                });

                const rgb = (s) => (String(s).match(/[\d.]+/g) || []).slice(0, 3).map(Number);
                const lum = (s) => { const [r, g, b] = rgb(s); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

                if (!h.ada) { console.log(`    OS ${os} @ ${layar.n}: dialog tidak muncul`); await page.close(); continue; }

                const tema = lum(h.bg) > 200 ? "PUTIH" : (lum(h.bg) < 80 ? "gelap" : "abu-abu");
                const judulPotong = h.judul && h.judul.scrollW > h.judul.clientW + 2;
                const isiPotong = h.isi && h.isi.scrollW > h.isi.clientW + 2;

                console.log(`    OS ${os.padEnd(5)} @ ${layar.n.padEnd(7)}: bg=${h.bg} (${tema})  popup=${h.popupW}px x=${h.popupX}`);
                console.log(`      emulasi OS terbaca: ${osTerbaca ? "gelap" : "terang"}`);
                console.log(`      judul ${h.judul.w}x${h.judul.h} fs=${h.judul.fs} scrollW=${h.judul.scrollW} clientW=${h.judul.clientW} ${judulPotong ? "❌ TERPOTONG" : "✅ utuh"}`);
                console.log(`      isi   ${h.isi.w}x${h.isi.h} fs=${h.isi.fs} scrollW=${h.isi.scrollW} clientW=${h.isi.clientW} ${isiPotong ? "❌ TERPOTONG" : "✅ utuh"}`);

                await page.screenshot({ path: path.join(ROOT, "tmp", `DIALOG-${os}-${layar.n}.png`) });
                await page.close();
            }
        }
        console.log("");
    } finally {
        await browser.close();
    }
})();
