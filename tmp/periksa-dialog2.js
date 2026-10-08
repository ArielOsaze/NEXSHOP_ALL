/*
  TANGKAP DIALOG KONFIRMASI "Hitung Harga Jual Otomatis" (versi 2)

  Versi pertama gagal karena memuat /admin/login -- halaman itu TIDAK memuat
  SweetAlert (hanya dashboard yang memuatnya dari CDN). Sekarang SweetAlert
  dimuat langsung, lalu dialog dibuka dengan MARKUP YANG SAMA seperti
  catalogSync.js baris 490-497.

  Yang diperiksa:
    - latar & warna teks (gelap? konsisten dengan tema admin?)
    - lebar dialog vs layar
    - font (min 12,8px)
    - ukuran & posisi tombol
    - ada yang terpotong / luber?
*/

const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));
const puppeteer = require(path.join(ROOT, "node_modules", "puppeteer-core"));

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox"]
    });
    try {
        for (const ukuran of [{ w: 1440, h: 900, n: "desktop" }, { w: 390, h: 844, n: "mobile" }]) {
            const page = await browser.newPage();
            await page.setViewport({ width: ukuran.w, height: ukuran.h });

            // SweetAlert dimuat di sini (dashboard memuatnya dari CDN).
            await page.setContent(`<!DOCTYPE html><html class="dark" data-theme="dark" data-bs-theme="dark">
                <head><meta charset="utf-8">
                <link rel="stylesheet" href="https://nexshop.cloud/admin/css/admin-fixes.css">
                <script src="https://cdn.jsdelivr.net/npm/sweetalert2@11.26.25"></script>
                <style>body{background:#0a0b0f;color:#e8eaed;font-family:Inter,system-ui,sans-serif;padding:40px}</style>
                </head><body><h1>Latar dashboard admin</h1></body></html>`, { waitUntil: "networkidle2", timeout: 60000 });
            await new Promise((r) => setTimeout(r, 1500));

            const adaSwal = await page.evaluate(() => typeof Swal !== "undefined");
            if (!adaSwal) { console.log(`  ${ukuran.n}: SweetAlert tidak termuat`); await page.close(); continue; }

            await page.evaluate(() => {
                Swal.fire({
                    title: "Hitung ulang harga jual 9 produk?",
                    html: `<div class="text-start small">Berlaku untuk <b>semua produk</b> yang cocok dengan filter sekarang, bukan cuma yang tampil di halaman ini.</div>`,
                    icon: "warning",
                    showCancelButton: true,
                    confirmButtonText: "Hitung ulang harga jual",
                    cancelButtonText: "Batal"
                });
            });
            await new Promise((r) => setTimeout(r, 2000));

            const h = await page.evaluate(() => {
                const pop = document.querySelector(".swal2-popup");
                if (!pop) return { ada: false };
                const c = getComputedStyle(pop);
                const r = pop.getBoundingClientRect();
                const info = (sel) => {
                    const el = document.querySelector(sel);
                    if (!el) return null;
                    const cr = el.getBoundingClientRect();
                    const cc = getComputedStyle(el);
                    return { teks: (el.innerText || "").trim().slice(0, 55), w: Math.round(cr.width), h: Math.round(cr.height), x: Math.round(cr.x), y: Math.round(cr.y), bg: cc.backgroundColor, color: cc.color, fs: cc.fontSize };
                };
                return {
                    ada: true,
                    popup: { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y), bg: c.backgroundColor, color: c.color },
                    judul: info(".swal2-title"), isi: info(".swal2-html-container"),
                    ok: info(".swal2-confirm"), batal: info(".swal2-cancel"),
                    lebarLayar: window.innerWidth
                };
            });

            if (!h.ada) { console.log(`  ${ukuran.n}: dialog tidak muncul`); await page.close(); continue; }

            console.log(`\n  ═══ ${ukuran.n.toUpperCase()} (${ukuran.w}px) ═══`);
            console.log(`    popup : ${h.popup.w}x${h.popup.h}px di (${h.popup.x},${h.popup.y}) bg=${h.popup.bg}`);
            if (h.judul) console.log(`    judul : "${h.judul.teks}" fs=${h.judul.fs} color=${h.judul.color}`);
            if (h.isi) console.log(`    isi   : "${h.isi.teks}" fs=${h.isi.fs} color=${h.isi.color}`);
            if (h.ok) console.log(`    tombol: "${h.ok.teks}" ${h.ok.w}x${h.ok.h} y=${h.ok.y} bg=${h.ok.bg}`);
            if (h.batal) console.log(`    batal : "${h.batal.teks}" ${h.batal.w}x${h.batal.h} y=${h.batal.y} bg=${h.batal.bg}`);

            const temuan = [];
            const rgb = (s) => (String(s).match(/[\d.]+/g) || []).slice(0, 3).map(Number);
            const lum = (s) => { const [r, g, b] = rgb(s); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

            if (lum(h.popup.bg) > 200) temuan.push(`latar dialog TERANG (${h.popup.bg}) di tema gelap`);
            if (h.judul && parseFloat(h.judul.fs) < 12.8) temuan.push(`judul ${h.judul.fs} < 12,8px`);
            if (h.isi && parseFloat(h.isi.fs) < 12.8) temuan.push(`isi ${h.isi.fs} < 12,8px`);
            if (h.ok && h.ok.h < 36) temuan.push(`tombol konfirmasi hanya ${h.ok.h}px tinggi`);
            if (h.ok && h.batal && h.ok.y !== h.batal.y) temuan.push(`tombol tidak sebaris (ok y=${h.ok.y}, batal y=${h.batal.y})`);
            if (h.popup.w > h.lebarLayar - 16) temuan.push(`dialog menyentuh tepi (${h.popup.w} vs ${h.lebarLayar})`);

            console.log("    ── hasil ──");
            if (temuan.length) temuan.forEach((t) => console.log("    ❌ " + t));
            else console.log("    ✅ tidak ada temuan");

            await page.screenshot({ path: path.join(ROOT, "tmp", `DIALOG-${ukuran.n}.png`) });
            await page.close();
        }
        console.log("\n  screenshot: tmp/DIALOG-desktop.png, tmp/DIALOG-mobile.png\n");
    } finally {
        await browser.close();
    }
})();
