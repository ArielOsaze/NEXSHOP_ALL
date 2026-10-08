/*
  BUKTI VISUAL: dialog di layar sempit (666px) setelah perbaikan
  ═══════════════════════════════════════════════════════════════════════

  Mengambil tangkapan layar pada lebar yang SAMA dengan tangkapan layar
  pemilik toko (666px), supaya bisa dibandingkan langsung.

  Yang harus terlihat:
    - Judul UTUH: "Terapkan kode promo ke 18 produk?"
    - Isi UTUH: "Berlaku untuk semua produk yang cocok dengan filter sekarang..."
    - Dialog di atas sidebar, tidak ada yang terpotong
*/

const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const puppeteer = require(path.join(ROOT, "node_modules", "puppeteer-core"));
const fixture = require(path.join(ROOT, "regtest", "admin-redesign-fixture.js"));
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));

(async () => {
    const { server, base } = await fixture.startFixtureServer({ port: 0, role: "admin" });
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    try {
        for (const w of [666, 900, 1440]) {
            const page = await browser.newPage();
            await page.setViewport({ width: w, height: 700 });

            await page.evaluateOnNewDocument(() => {
                sessionStorage.setItem("nexshop-admin-token", "fixture-only");
                sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
            });
            await page.setRequestInterception(true);
            page.on("request", (req) => {
                if (/sweetalert2/i.test(req.url())) {
                    req.respond({
                        status: 200, contentType: "application/javascript; charset=utf-8",
                        headers: { "Access-Control-Allow-Origin": "*" },
                        body: fs.readFileSync(path.join(ROOT, "tmp", "vendor", "sweetalert2.all.min.js"), "utf8")
                    });
                } else req.continue();
            });

            await page.goto(base + "/admin/dashboard.html", { waitUntil: "networkidle2", timeout: 60000 });
            await new Promise((r) => setTimeout(r, 4000));

            await page.evaluate(() => {
                Swal.fire({
                    title: "Terapkan kode promo ke 18 produk?",
                    html: `<div class="text-start small">Berlaku untuk <b>semua produk</b> yang cocok dengan filter sekarang, bukan cuma yang tampil di halaman ini.</div>`,
                    icon: "warning", showCancelButton: true,
                    confirmButtonText: "Terapkan", cancelButtonText: "Batal"
                });
            });
            await new Promise((r) => setTimeout(r, 1800));

            // Ukur apakah teks benar-benar utuh (tidak terpotong)
            const m = await page.evaluate(() => {
                const judul = document.querySelector(".swal2-title");
                const isi = document.querySelector(".swal2-html-container");
                const pop = document.querySelector(".swal2-popup");
                const rp = pop.getBoundingClientRect();
                return {
                    judulTeks: judul.textContent.trim(),
                    judulTerpotong: judul.scrollWidth > judul.clientWidth + 2,
                    isiTerpotong: isi.scrollWidth > isi.clientWidth + 2,
                    dialogKiri: Math.round(rp.left),
                    dialogLebar: Math.round(rp.width),
                    layar: window.innerWidth,
                    // Apakah seluruh kotak dialog ada di dalam layar?
                    muatPenuh: rp.left >= 0 && rp.right <= window.innerWidth
                };
            });

            console.log(`\n  ── LAYAR ${m.layar}px ──`);
            console.log(`     dialog: kiri ${m.dialogKiri}px, lebar ${m.dialogLebar}px`);
            console.log(`     muat penuh di layar: ${m.muatPenuh ? "✅ YA" : "❌ TIDAK"}`);
            console.log(`     judul : "${m.judulTeks.slice(0, 60)}"`);
            console.log(`     judul terpotong : ${m.judulTerpotong ? "❌ YA" : "✅ tidak"}`);
            console.log(`     isi terpotong   : ${m.isiTerpotong ? "❌ YA" : "✅ tidak"}`);

            await page.screenshot({ path: `tmp/DIALOG-FIX-${w}.png` });
            console.log(`     📸 tmp/DIALOG-FIX-${w}.png`);
            await page.close();
        }
    } finally {
        await browser.close();
        server.close();
    }
})().catch((e) => { console.log("  ❌ " + e.message); process.exit(1); });
