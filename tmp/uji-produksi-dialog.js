/*
  UJI LANGSUNG DI PRODUKSI: DIALOG ADMIN & GULIR HALAMAN
  ═══════════════════════════════════════════════════════════════════════

  FAKTA YANG SUDAH DIKUMPULKAN:
    - Di sandbox (fixture), dialog SELALU di tengah, tidak tertutup sidebar
    - Di gambar pemilik toko, dialog tampak terpotong di kiri
    - CSS produksi BERBEDA dari repo (admin-fixes.css 16363 vs 16479 byte)
    - Ada elemen ber-z-index 12000 di style.css (di atas dialog z=1060)

  YANG DIUJI DI SINI: halaman produksi yang SUNGGUHAN.
  Bedanya dengan sandbox:
    - CSS yang dimuat adalah versi PRODUKSI (bukan repo)
    - Semua skrip produksi ikut jalan (theme-init, csp-display, dll)

  Kalau di sini dialognya BENAR, berarti masalahnya ada di lingkungan
  perangkat pemilik toko (ukuran layar/zoom) -- bukan di kode.
  Kalau SALAH, berarti ada bug yang hanya muncul di produksi.
*/

const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const puppeteer = require(path.join(ROOT, "node_modules", "puppeteer-core"));
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));

const LEBAR = [1440, 1024, 820, 700, 666, 560, 480];

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-dev-shm-usage"]
    });

    try {
        console.log(`\n  ═══════════════════════════════════════════════════════════════════════`);
        console.log(`  UJI DI PRODUKSI (nexshop.cloud) -- CSS & SKRIP ASLI`);
        console.log(`  ═══════════════════════════════════════════════════════════════════════\n`);

        for (const w of LEBAR) {
            const page = await browser.newPage();
            await page.setViewport({ width: w, height: 900 });

            // Token sesi palsu supaya dashboard terbuka (API akan gagal,
            // tapi dialog tetap bisa diuji karena SweetAlert dari CDN)
            await page.evaluateOnNewDocument(() => {
                sessionStorage.setItem("nexshop-admin-token", "uji-tampilan-saja");
                sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
            });

            const errorJs = [];
            page.on("pageerror", (e) => errorJs.push(e.message.slice(0, 70)));

            let swalAda = false;
            try {
                await page.goto("https://nexshop.cloud/admin/dashboard", { waitUntil: "domcontentloaded", timeout: 45000 });
                await new Promise((r) => setTimeout(r, 6000));
                swalAda = await page.evaluate(() => typeof Swal !== "undefined");
            } catch (e) {
                console.log(`  ${String(w).padEnd(6)} gagal memuat: ${e.message.slice(0, 50)}`);
                await page.close();
                continue;
            }

            if (!swalAda) {
                const url = page.url();
                console.log(`  ${String(w).padEnd(6)} SweetAlert tidak ada (URL: ${url.replace("https://nexshop.cloud", "").slice(0, 34)})`);
                await page.close();
                continue;
            }

            await page.evaluate(() => {
                Swal.fire({
                    title: "Terapkan kode promo ke 18 produk?",
                    html: `<div class="text-start small">Berlaku untuk <b>semua produk</b> yang cocok dengan filter sekarang, bukan cuma yang tampil di halaman ini.</div>`,
                    icon: "warning", showCancelButton: true,
                    confirmButtonText: "Terapkan", cancelButtonText: "Batal"
                });
            });
            await new Promise((r) => setTimeout(r, 1800));

            const m = await page.evaluate(() => {
                const pop = document.querySelector(".swal2-popup");
                const kont = document.querySelector(".swal2-container");
                if (!pop || !kont) return { ada: false };
                const rp = pop.getBoundingClientRect();
                const cs = getComputedStyle(pop);

                // Titik kiri-tengah dialog: siapa yang tampak di sana?
                const titik = document.elementFromPoint(Math.round(rp.left + 12), Math.round(rp.top + rp.height / 2));

                return {
                    ada: true,
                    kiri: Math.round(rp.left), lebar: Math.round(rp.width), atas: Math.round(rp.top),
                    layar: window.innerWidth,
                    fontSizeJudul: getComputedStyle(document.querySelector(".swal2-title")).fontSize,
                    maxWidthPopup: cs.maxWidth,
                    // Apakah dialog keluar layar?
                    keluarKiri: rp.left < 0, keluarKanan: rp.right > window.innerWidth,
                    // Yang tampak di titik kiri dialog
                    diTitik: titik ? {
                        kelas: (titik.className || titik.tagName).toString().trim().split(/\s+/).slice(0, 2).join(" ").slice(0, 34),
                        bagianDialog: !!titik.closest(".swal2-container")
                    } : null,
                    // Apakah body dikunci (overflow hidden) saat dialog terbuka?
                    bodyOverflow: getComputedStyle(document.body).overflow,
                    htmlOverflow: getComputedStyle(document.documentElement).overflow,
                    // Posisi gulir halaman
                    scrollY: Math.round(window.scrollY),
                    bisaGulir: document.documentElement.scrollHeight > window.innerHeight
                };
            });

            if (!m.ada) { console.log(`  ${String(w).padEnd(6)} dialog tidak terbuka`); await page.close(); continue; }

            const tengahIdeal = Math.round((m.layar - m.lebar) / 2);
            const geser = m.kiri - tengahIdeal;
            const status = Math.abs(geser) <= 2 ? "✅ tengah" : `❌ geser ${geser}px`;

            console.log(`  ${String(w).padEnd(6)} dialog kiri ${String(m.kiri).padStart(4)}px lbr ${m.lebar}px  ${status}`);
            console.log(`         ${" ".repeat(6)} keluar layar: ${m.keluarKiri ? "KIRI ❌" : m.keluarKanan ? "KANAN ❌" : "tidak ✅"}   font judul ${m.fontSizeJudul}  max-width ${m.maxWidthPopup}`);
            console.log(`         ${" ".repeat(6)} body overflow: ${m.bodyOverflow}   html: ${m.htmlOverflow}   gulir halaman: ${m.bisaGulir ? "YA" : "tidak"}`);
            if (m.diTitik) {
                console.log(`         ${" ".repeat(6)} di titik kiri dialog: "${m.diTitik.kelas}" ${m.diTitik.bagianDialog ? "✅ bagian dialog" : "❌ BUKAN dialog -- TERTUTUP!"}`);
            }

            await page.screenshot({ path: `tmp/PROD-DIALOG-${w}.png` });
            await page.close();
        }

        console.log(`\n  Screenshot: tmp/PROD-DIALOG-<lebar>.png\n`);
    } finally {
        await browser.close();
    }
})().catch((e) => { console.log("  ❌ " + e.message); process.exit(1); });
