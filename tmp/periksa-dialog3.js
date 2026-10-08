/*
  UJI DIALOG KONFIRMASI DENGAN CSS DASHBOARD ASLI

  Versi sebelumnya memuat admin-fixes.css saja dan hasilnya dialog PUTIH.
  Screenshot pemilik toko menunjukkan dialog GELAP -- kemungkinan karena
  SweetAlert2 v11 punya mode gelap otomatis dari `prefers-color-scheme`,
  sehingga tampilannya BERGANTUNG SETELAN OS, bukan tema aplikasi.

  Uji ini memuat SEMUA CSS yang dashboard admin pakai, lalu membuka dialog
  dengan markup yang sama seperti catalogSync.js. Diuji dua preferensi:
    - OS terang (prefers-color-scheme: light)
    - OS gelap  (prefers-color-scheme: dark)

  Yang dicari: apakah dialog BERGANTUNG pada setelan OS, dan apakah ada
  teks yang TERPOTONG (scrollWidth > clientWidth).
*/

const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));
const puppeteer = require(path.join(ROOT, "node_modules", "puppeteer-core"));

// CSS dashboard yang benar-benar dimuat (dari <link> di dashboard.html)
const HTML = fs.readFileSync(path.join(ROOT, "nexshop-frontend/admin/dashboard.html"), "utf8");
const CSS_LOKAL = [...HTML.matchAll(/href="([^"]*\.css)[^"]*"/g)]
    .map((m) => m[1])
    .filter((h) => !/^https?:/.test(h))
    .map((h) => h.replace(/^\//, "").replace(/^\.\.\//, ""))
    .filter((v, i, a) => a.indexOf(v) === i);

const bacaCss = (rel) => {
    for (const kandidat of [
        path.join(ROOT, "nexshop-frontend", rel),
        path.join(ROOT, "nexshop-frontend/admin", rel)
    ]) {
        if (fs.existsSync(kandidat)) return fs.readFileSync(kandidat, "utf8");
    }
    return "";
};

(async () => {
    console.log("\n  CSS dashboard yang dimuat: " + CSS_LOKAL.join(", ") + "\n");
    const cssGabung = CSS_LOKAL.map(bacaCss).join("\n");

    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox"]
    });
    try {
        for (const preferensi of ["light", "dark"]) {
            const page = await browser.newPage();
            await page.setViewport({ width: 1440, height: 900 });
            await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: preferensi }]);

            await page.setContent(`<!DOCTYPE html><html class="dark" data-theme="dark" data-bs-theme="dark">
                <head><meta charset="utf-8">
                <style>${cssGabung}</style>
                <script src="https://cdn.jsdelivr.net/npm/sweetalert2@11.26.25"></script>
                </head><body class="dark"><h1>latar dashboard</h1></body></html>`,
                { waitUntil: "networkidle2", timeout: 60000 });
            await new Promise((r) => setTimeout(r, 1200));

            const ada = await page.evaluate(() => typeof Swal !== "undefined");
            if (!ada) { console.log(`  ${preferensi}: SweetAlert tidak termuat`); await page.close(); continue; }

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
            await new Promise((r) => setTimeout(r, 1800));

            const h = await page.evaluate(() => {
                const pop = document.querySelector(".swal2-popup");
                if (!pop) return { ada: false };
                const c = getComputedStyle(pop);
                const r = pop.getBoundingClientRect();
                const ukur = (sel) => {
                    const el = document.querySelector(sel);
                    if (!el) return null;
                    const cr = el.getBoundingClientRect();
                    const cc = getComputedStyle(el);
                    return {
                        teks: (el.innerText || "").trim().slice(0, 45),
                        w: Math.round(cr.width), h: Math.round(cr.height), x: Math.round(cr.x),
                        scrollW: el.scrollWidth, clientW: el.clientWidth,
                        bg: cc.backgroundColor, color: cc.color, fs: cc.fontSize,
                        // Terpotong? scrollWidth > clientWidth + 2
                        terpotong: el.scrollWidth > el.clientWidth + 2
                    };
                };
                return {
                    ada: true,
                    popup: { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), bg: c.backgroundColor, color: c.color },
                    judul: ukur(".swal2-title"),
                    isi: ukur(".swal2-html-container"),
                    ok: ukur(".swal2-confirm"),
                    batal: ukur(".swal2-cancel"),
                    // Apakah ada elemen yang lebih lebar dari dialog?
                    adaYangLuber: [...pop.querySelectorAll("*")].some((el) => el.scrollWidth > el.clientWidth + 2),
                    lebarLayar: window.innerWidth
                };
            });

            if (!h.ada) { console.log(`  ${preferensi}: dialog tidak muncul`); await page.close(); continue; }

            const rgb = (s) => (String(s).match(/[\d.]+/g) || []).slice(0, 3).map(Number);
            const lum = (s) => { const [r, g, b] = rgb(s); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

            console.log(`  ═══ preferensi OS: ${preferensi.toUpperCase()} ═══`);
            console.log(`    dialog : ${h.popup.w}x${h.popup.h}px di X=${h.popup.x}  bg=${h.popup.bg} (lum ${lum(h.popup.bg).toFixed(0)})`);
            console.log(`    judul  : "${h.judul.teks}" ${h.judul.w}x${h.judul.h} fs=${h.judul.fs} color=${h.judul.color}`);
            console.log(`             scrollW=${h.judul.scrollW} clientW=${h.judul.clientW} ${h.judul.terpotong ? "❌ TERPOTONG" : "✅ utuh"}`);
            console.log(`    isi    : "${h.isi.teks}" ${h.isi.w}x${h.isi.h} fs=${h.isi.fs}`);
            console.log(`             scrollW=${h.isi.scrollW} clientW=${h.isi.clientW} ${h.isi.terpotong ? "❌ TERPOTONG" : "✅ utuh"}`);
            console.log(`    tombol : "${h.ok.teks}" ${h.ok.w}x${h.ok.h}`);
            console.log(`    batal  : "${h.batal.teks}" ${h.batal.w}x${h.batal.h}`);

            const temuan = [];
            if (lum(h.popup.bg) > 200) temuan.push("dialog TERANG");
            else temuan.push("dialog gelap");
            if (h.judul.terpotong) temuan.push("JUDUL TERPOTONG");
            if (h.isi.terpotong) temuan.push("ISI TERPOTONG");
            if (h.adaYangLuber) temuan.push("ada elemen luber di dalam dialog");
            console.log(`    -> ${temuan.join(" · ")}\n`);

            await page.screenshot({ path: path.join(ROOT, "tmp", `DIALOG-os-${preferensi}.png`) });
            await page.close();
        }
    } finally {
        await browser.close();
    }
    console.log("  screenshot: tmp/DIALOG-os-light.png, tmp/DIALOG-os-dark.png\n");
})();
