/*
  UJI DIALOG DI PRODUKSI DENGAN CSS PRODUKSI YANG SEBENARNYA
  ═══════════════════════════════════════════════════════════════════════

  KENAPA SKRIP SEBELUMNYA GAGAL MEMBACA ATURAN CSS:

  Aku memakai `document.styleSheets` + `cssRules` untuk mencari aturan.
  Cara itu GAGAL untuk lembar gaya dari domain lain, dan di halaman login
  hasilnya kosong padahal berkas CSS-nya jelas dimuat (dibuktikan dengan
  mengambil isinya lewat fetch: 18.430 byte, memuat 12050 / place-items /
  min(512px)).

  Jadi pemeriksaannya diubah: ambil ISI BERKAS CSS-nya langsung, bukan
  lewat CSSOM.

  Skrip ini memuat halaman PRODUKSI, mengambil CSS produksi, menyuntikkan
  SweetAlert, membuka dialog, lalu MENGUKUR posisinya di halaman itu.
*/

const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const puppeteer = require(path.join(ROOT, "node_modules", "puppeteer-core"));
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));

const SWAL = fs.readFileSync(path.join(ROOT, "tmp", "vendor", "sweetalert2.all.min.js"), "utf8");
const LEBAR = [1440, 1024, 820, 666, 480, 390];

(async () => {
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    try {
        console.log(`\n  ════════════════════════════════════════════════════════════════════`);
        console.log(`  DIALOG DI PRODUKSI (CSS produksi + SweetAlert), SESUDAH PERBAIKAN`);
        console.log(`  ════════════════════════════════════════════════════════════════════\n`);

        for (const w of LEBAR) {
            const page = await browser.newPage();
            await page.setViewport({ width: w, height: 800 });

            await page.goto("https://nexshop.cloud/admin/login", { waitUntil: "networkidle2", timeout: 60000 });
            await new Promise((r) => setTimeout(r, 2500));

            // Pastikan CSS produksi memuat perbaikan (ambil ISI berkas, bukan CSSOM)
            const cssOk = await page.evaluate(async () => {
                const link = Array.from(document.querySelectorAll("link[rel=stylesheet]"))
                    .map((l) => l.href).filter((h) => /admin-fixes/.test(h))[0];
                if (!link) return { ada: false };
                const teks = await (await fetch(link)).text();
                return {
                    ada: true, panjang: teks.length,
                    z: teks.includes("12050"), pi: teks.includes("place-items"), min: teks.includes("min(512px")
                };
            });

            // Suntikkan SweetAlert.
            //
            // `page.addScriptTag()` TIDAK bisa dipakai di sini: CSP situs
            // memblokir skrip yang disisipkan dari luar, jadi Swal tetap
            // undefined. Yang berhasil adalah menjalankan kodenya lewat eval
            // di dalam halaman (sudah diuji: addScriptTag -> undefined,
            // eval -> function).
            await page.evaluate((kode) => { (0, eval)(kode); }, SWAL);
            await new Promise((r) => setTimeout(r, 800));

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
                const judul = document.querySelector(".swal2-title");
                const isi = document.querySelector(".swal2-html-container");
                const titik = document.elementFromPoint(Math.round(rp.left + 12), Math.round(rp.top + rp.height / 2));
                return {
                    ada: true,
                    kiri: Math.round(rp.left), lebar: Math.round(rp.width), atas: Math.round(rp.top),
                    layar: window.innerWidth,
                    muatPenuh: rp.left >= -1 && rp.right <= window.innerWidth + 1,
                    judulTeks: judul ? judul.textContent.trim() : "",
                    judulTerpotong: judul ? judul.scrollWidth > judul.clientWidth + 2 : null,
                    isiTerpotong: isi ? isi.scrollWidth > isi.clientWidth + 2 : null,
                    zKont: getComputedStyle(kont).zIndex,
                    posKont: getComputedStyle(kont).position,
                    diAtasDialog: titik ? !!titik.closest(".swal2-container") : null
                };
            });

            console.log(`  ── LAYAR ${w}px ──`);
            console.log(`     CSS produksi: ${cssOk.ada ? cssOk.panjang + " byte · z12050 " + (cssOk.z ? "✅" : "❌") + " · place-items " + (cssOk.pi ? "✅" : "❌") + " · min(512px) " + (cssOk.min ? "✅" : "❌") : "tidak ditemukan"}`);
            if (m.ada) {
                console.log(`     dialog      : kiri ${m.kiri}px lbr ${m.lebar}px (layar ${m.layar}px) posisi ${m.posKont} z ${m.zKont}`);
                console.log(`     muat penuh  : ${m.muatPenuh ? "✅ YA" : "❌ TIDAK"}`);
                console.log(`     judul utuh  : ${m.judulTerpotong === false ? "✅ YA" : "❌ TERPOTONG"}`);
                console.log(`     isi utuh    : ${m.isiTerpotong === false ? "✅ YA" : "❌ TERPOTONG"}`);
                console.log(`     tidak tertutup: ${m.diAtasDialog ? "✅ YA" : "❌ TERTUTUP"}`);
                await page.screenshot({ path: `tmp/PROD-FIX-${w}.png` });
            } else {
                console.log(`     ❌ dialog tidak terbuka`);
            }
            console.log("");
            await page.close();
        }
    } finally {
        await browser.close();
    }
})().catch((e) => { console.log("  ❌ " + e.message); process.exit(1); });
