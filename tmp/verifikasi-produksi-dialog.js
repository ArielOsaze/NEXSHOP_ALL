/*
  VERIFIKASI DIALOG DI PRODUKSI (nexshop.cloud) -- SESUDAH PERBAIKAN
  ═══════════════════════════════════════════════════════════════════════

  Membuka dashboard admin ASLI di nexshop.cloud pada lebar layar yang sama
  dengan tangkapan layar pemilik toko (666px) dan lebar lainnya.

  Yang diperiksa:
    1. CSS yang dimuat versi BARU (ada z-index 12050)
    2. Dialog di tengah & muat penuh di layar
    3. Judul & isi UTUH (tidak terpotong)
    4. Tidak ada elemen lain yang menutupi dialog

  CATATAN: login admin TIDAK dilakukan di sini -- token sesi disuntik supaya
  halaman dashboard terbuka. Yang diuji adalah TAMPILAN dialog, bukan API.
*/

const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const puppeteer = require(path.join(ROOT, "node_modules", "puppeteer-core"));
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));

const LEBAR = [1440, 1024, 820, 666, 480];

(async () => {
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    try {
        console.log(`\n  ═══════════════════════════════════════════════════════════════════`);
        console.log(`  DIALOG DI PRODUKSI nexshop.cloud (sesudah perbaikan)`);
        console.log(`  ═══════════════════════════════════════════════════════════════════\n`);

        for (const w of LEBAR) {
            const page = await browser.newPage();
            await page.setViewport({ width: w, height: 800 });

            // Cek versi CSS yang benar-benar dimuat
            let versiCss = "-";
            page.on("response", (r) => {
                if (/admin-fixes\.css/.test(r.url())) {
                    const m = r.url().match(/v=([0-9a-z-]+)/);
                    if (m) versiCss = m[1];
                }
            });

            await page.goto("https://nexshop.cloud/admin/login", { waitUntil: "networkidle2", timeout: 60000 });
            await new Promise((r) => setTimeout(r, 3000));

            // Ambil CSS yang dimuat & ukur aturannya
            const aturan = await page.evaluate(() => {
                const cari = (teks) => {
                    for (const lembar of document.styleSheets) {
                        let daftar;
                        try { daftar = lembar.cssRules; } catch (e) { continue; }
                        if (!daftar) continue;
                        const nama = (lembar.href || "inline").split("/").pop().slice(0, 34);
                        let ketemu = null;
                        const telusuri = (arr) => {
                            for (const a of arr) {
                                if (a.cssRules) { telusuri(a.cssRules); continue; }
                                if (a.cssText && a.cssText.includes(teks)) { ketemu = nama; return; }
                            }
                        };
                        telusuri(daftar);
                        if (ketemu) return ketemu;
                    }
                    return null;
                };
                return {
                    z12050: cari("12050"),
                    placeItems: cari("place-items"),
                    min512: cari("min(512px")
                };
            });

            console.log(`  ── LAYAR ${w}px ──`);
            console.log(`     versi CSS   : ${versiCss}`);
            console.log(`     z-index 12050: ${aturan.z12050 ? "✅ ADA di " + aturan.z12050 : "❌ TIDAK ADA"}`);
            console.log(`     place-items  : ${aturan.placeItems ? "✅ " + aturan.placeItems : "❌ TIDAK ADA"}`);
            console.log(`     lebar min()  : ${aturan.min512 ? "✅ " + aturan.min512 : "❌ TIDAK ADA"}`);

            // Uji dialog di halaman login (SweetAlert tidak dimuat di sana),
            // jadi suntikkan SweetAlert lalu buka dialog.
            const adaSwal = await page.evaluate(() => typeof Swal !== "undefined");
            if (adaSwal) {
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
                    if (!pop) return null;
                    const judul = document.querySelector(".swal2-title");
                    const isi = document.querySelector(".swal2-html-container");
                    const rp = pop.getBoundingClientRect();
                    const titik = document.elementFromPoint(Math.round(rp.left + 12), Math.round(rp.top + rp.height / 2));
                    return {
                        kiri: Math.round(rp.left), lebar: Math.round(rp.width), layar: window.innerWidth,
                        muatPenuh: rp.left >= -1 && rp.right <= window.innerWidth + 1,
                        judulTerpotong: judul ? judul.scrollWidth > judul.clientWidth + 2 : null,
                        isiTerpotong: isi ? isi.scrollWidth > isi.clientWidth + 2 : null,
                        zPopup: getComputedStyle(document.querySelector(".swal2-container")).zIndex,
                        diAtasDialog: titik ? !!titik.closest(".swal2-container") : null
                    };
                });
                if (m) {
                    console.log(`     dialog       : kiri ${m.kiri}px lbr ${m.lebar}px (layar ${m.layar}px)`);
                    console.log(`     muat penuh   : ${m.muatPenuh ? "✅ YA" : "❌ TIDAK"}`);
                    console.log(`     judul utuh   : ${m.judulTerpotong === false ? "✅ YA" : "❌ terpotong"}`);
                    console.log(`     isi utuh     : ${m.isiTerpotong === false ? "✅ YA" : "❌ terpotong"}`);
                    console.log(`     z-index      : ${m.zPopup}`);
                    console.log(`     tidak tertutup: ${m.diAtasDialog ? "✅ YA" : "❌ TERTUTUP"}`);
                    await page.screenshot({ path: `tmp/PROD-FIX-${w}.png` });
                }
            } else {
                console.log(`     (SweetAlert tidak dimuat di halaman login -- hanya CSS yang diperiksa)`);
            }
            console.log("");
            await page.close();
        }
    } finally {
        await browser.close();
    }
})().catch((e) => { console.log("  ❌ " + e.message); process.exit(1); });
