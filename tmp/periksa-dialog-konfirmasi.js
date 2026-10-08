/*
  TANGKAP DIALOG KONFIRMASI "Hitung Harga Jual Otomatis"

  Dialog ini dibuat oleh Swal.fire() di catalogSync.js baris 490-497:
    title : "Hitung ulang harga jual 9 produk?"
    html  : "Berlaku untuk semua produk yang cocok dengan filter sekarang..."
    icon  : "warning"

  Pemilik toko mengirim screenshot dialog ini dan tampaknya ada yang tidak
  beres. Yang diperiksa di sini (tanpa perlu login -- dialog dipanggil
  langsung dengan markup yang sama):
    - warna latar & teks (apakah gelap, konsisten dengan tema admin)
    - lebar dialog vs layar
    - apakah ada yang terpotong / luber
    - posisi & ukuran tombol
    - font (min 12,8px)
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
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 900 });

        // Muat dashboard admin supaya CSS + SweetAlert-nya ikut termuat
        await page.goto("https://nexshop.cloud/admin/login", { waitUntil: "domcontentloaded", timeout: 60000 });
        await new Promise((r) => setTimeout(r, 3000));

        // Panggil dialog dengan MARKUP YANG SAMA seperti catalogSync.js
        await page.evaluate(() => {
            if (typeof Swal === "undefined") return false;
            Swal.fire({
                title: "Hitung ulang harga jual 9 produk?",
                html: `<div class="text-start small">Berlaku untuk <b>semua produk</b> yang cocok dengan filter sekarang, bukan cuma yang tampil di halaman ini.</div>`,
                icon: "warning",
                showCancelButton: true,
                confirmButtonText: "Hitung ulang harga jual",
                cancelButtonText: "Batal"
            });
            return true;
        });
        await new Promise((r) => setTimeout(r, 2500));

        const h = await page.evaluate(() => {
            const pop = document.querySelector(".swal2-popup");
            if (!pop) return { ada: false };
            const c = getComputedStyle(pop);
            const r = pop.getBoundingClientRect();
            const judul = document.querySelector(".swal2-title");
            const isi = document.querySelector(".swal2-html-container");
            const ok = document.querySelector(".swal2-confirm");
            const batal = document.querySelector(".swal2-cancel");
            const ikon = document.querySelector(".swal2-icon");
            const info = (el) => {
                if (!el) return null;
                const cr = el.getBoundingClientRect();
                const cc = getComputedStyle(el);
                return {
                    teks: (el.innerText || "").trim().slice(0, 60),
                    w: Math.round(cr.width), h: Math.round(cr.height),
                    x: Math.round(cr.x), y: Math.round(cr.y),
                    bg: cc.backgroundColor, color: cc.color, fs: cc.fontSize
                };
            };
            return {
                ada: true,
                popup: { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y), bg: c.backgroundColor, color: c.color },
                judul: info(judul),
                isi: info(isi),
                ok: info(ok),
                batal: info(batal),
                ikon: info(ikon),
                lebarLayar: window.innerWidth
            };
        });

        if (!h.ada) { console.log("  ❌ SweetAlert tidak tersedia / dialog tidak muncul"); return; }

        console.log("");
        console.log("  ═══ DIALOG KONFIRMASI ═══");
        console.log(`    popup   : ${h.popup.w}x${h.popup.h}px di (${h.popup.x},${h.popup.y})  bg=${h.popup.bg}`);
        console.log(`    layar   : ${h.lebarLayar}px  ->  dialog ${(h.popup.w / h.lebarLayar * 100).toFixed(0)}% layar`);
        console.log("");
        console.log("    judul   : " + (h.judul ? `"${h.judul.teks}" ${h.judul.w}x${h.judul.h} fs=${h.judul.fs} color=${h.judul.color}` : "-"));
        console.log("    isi     : " + (h.isi ? `"${h.isi.teks.slice(0, 50)}" ${h.isi.w}x${h.isi.h} fs=${h.isi.fs} color=${h.isi.color}` : "-"));
        console.log("    tombol  : " + (h.ok ? `"${h.ok.teks}" ${h.ok.w}x${h.ok.h} bg=${h.ok.bg}` : "-"));
        console.log("    batal   : " + (h.batal ? `"${h.batal.teks}" ${h.batal.w}x${h.batal.h} bg=${h.batal.bg}` : "-"));
        console.log("    ikon    : " + (h.ikon ? `${h.ikon.w}x${h.ikon.h}` : "-"));
        console.log("");

        // ── Pemeriksaan ──
        const temuan = [];
        const rgb = (s) => (String(s).match(/\d+/g) || []).slice(0, 3).map(Number);
        const lum = (s) => { const [r, g, b] = rgb(s); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

        if (lum(h.popup.bg) > 200) temuan.push(`latar dialog TERANG (${h.popup.bg}) di tema gelap`);
        if (h.judul && parseFloat(h.judul.fs) < 12.8) temuan.push(`judul font ${h.judul.fs} < 12,8px`);
        if (h.isi && parseFloat(h.isi.fs) < 12.8) temuan.push(`isi font ${h.isi.fs} < 12,8px`);
        if (h.ok && h.ok.w < 44) temuan.push(`tombol konfirmasi hanya ${h.ok.w}px lebar`);
        if (h.ok && h.ok.h < 36) temuan.push(`tombol konfirmasi hanya ${h.ok.h}px tinggi`);
        if (h.ok && lum(h.ok.bg) > 230 && lum(h.ok.color) > 200) temuan.push("tombol konfirmasi: teks terang di latar terang (tak terbaca)");
        if (h.batal && h.batal.y !== (h.ok && h.ok.y)) temuan.push("tombol konfirmasi & batal TIDAK sebaris");
        if (h.popup.w > h.lebarLayar - 20) temuan.push("dialog menyentuh tepi layar");

        console.log("  ═══ HASIL ═══");
        if (temuan.length) temuan.forEach((t) => console.log("    ❌ " + t));
        else console.log("    ✅ tidak ada temuan");
        console.log("");

        await page.screenshot({ path: path.join(ROOT, "tmp", "DIALOG-konfirmasi.png") });
        console.log("  screenshot: tmp/DIALOG-konfirmasi.png");
    } finally {
        await browser.close();
    }
})();
