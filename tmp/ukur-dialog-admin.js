/*
  UKUR DIALOG SWEETALERT DI DASHBOARD ADMIN ASLI
  ═══════════════════════════════════════════════════════════════════════

  MASALAH YANG DILAPORKAN PEMILIK TOKO (3 gambar):
    Dialog konfirmasi TERPOTONG di sisi kiri:
      judul  : "...8 produk?"          (harusnya "Terapkan kode promo ke 18 produk?")
      isi    : "...n filter sekarang"  (harusnya "Berlaku untuk semua produk yang
                                        cocok dengan filter sekarang...")
    Dialognya juga tidak di tengah layar -- menempel ke kiri.

  Yang diukur di sini (di DASHBOARD ASLI, bukan halaman tiruan):
    1. Kotak dialog: posisi, ukuran, apakah keluar dari layar
    2. Apakah judul & isi benar-benar terpotong (dibanding teks aslinya)
    3. Aturan CSS mana yang mengatur posisi/lebar dialog
    4. Nilai `transform` pada wadah-wadah induk (biang keladi klasik:
       `position: fixed` di dalam elemen ber-`transform` jadi relatif
       terhadap elemen itu, bukan terhadap layar)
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
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"]
    });

    try {
        for (const ukuran of [{ w: 1440, h: 900, n: "desktop" }, { w: 390, h: 844, n: "mobile" }]) {
            const page = await browser.newPage();
            await page.setViewport({ width: ukuran.w, height: ukuran.h });

            // Dua hal yang diperlukan supaya dashboard ASLI terbuka:
            //
            // 1. Token sesi. Tanpa ini dashboard melempar ke /admin/login.
            //    Cara yang sama dipakai regtest/admin-dashboard-layout.js.
            await page.evaluateOnNewDocument(() => {
                sessionStorage.setItem("nexshop-admin-token", "fixture-only");
                sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
            });

            // 2. SweetAlert dimuat dari CDN di dashboard. Sandbox tidak punya
            //    internet, jadi permintaan CDN dilayani berkas lokal yang
            //    sudah diunduh. Header CORS ikut dikirim -- tanpa itu browser
            //    menolak script dari origin berbeda (ERR_FAILED).
            await page.setRequestInterception(true);
            page.on("request", (req) => {
                if (/sweetalert2/i.test(req.url())) {
                    req.respond({
                        status: 200,
                        contentType: "application/javascript; charset=utf-8",
                        headers: { "Access-Control-Allow-Origin": "*" },
                        body: fs.readFileSync(path.join(ROOT, "tmp", "vendor", "sweetalert2.all.min.js"), "utf8")
                    });
                } else req.continue();
            });

            // Dashboard asli, API dilayani fixture
            await page.goto(base + "/admin/dashboard.html", { waitUntil: "networkidle2", timeout: 60000 });
            await new Promise((r) => setTimeout(r, 5000));

            const adaSwal = await page.evaluate(() => typeof Swal !== "undefined");
            console.log(`\n  ═══════════════════════════════════════════════════════════`);
            console.log(`  ${ukuran.n.toUpperCase()} ${ukuran.w}x${ukuran.h}   SweetAlert: ${adaSwal ? "ADA" : "TIDAK ADA"}`);
            console.log(`  ═══════════════════════════════════════════════════════════`);
            if (!adaSwal) { await page.close(); continue; }

            // Buka dialog dengan markup PERSIS seperti catalogSync.js
            await page.evaluate(() => {
                Swal.fire({
                    title: "Terapkan kode promo ke 18 produk?",
                    html: `<div class="text-start small">Berlaku untuk <b>semua produk</b> yang cocok dengan filter sekarang, bukan cuma yang tampil di halaman ini.</div>`,
                    icon: "warning",
                    showCancelButton: true,
                    confirmButtonText: "Terapkan",
                    cancelButtonText: "Batal"
                });
            });
            await new Promise((r) => setTimeout(r, 2000));

            const m = await page.evaluate(() => {
                const pop = document.querySelector(".swal2-popup");
                const kont = document.querySelector(".swal2-container");
                if (!pop) return { ada: false };

                const r = pop.getBoundingClientRect();
                const cs = getComputedStyle(pop);
                const csKont = kont ? getComputedStyle(kont) : {};
                const judul = document.querySelector(".swal2-title");
                const isi = document.querySelector(".swal2-html-container");

                // Cari wadah ber-transform di atas dialog -- ini penyebab klasik
                // `position: fixed` tidak menempel ke layar.
                const berTransform = [];
                let el = pop.parentElement;
                while (el && el !== document.documentElement) {
                    const c = getComputedStyle(el);
                    if (c.transform && c.transform !== "none") {
                        berTransform.push({
                            tag: el.tagName.toLowerCase(),
                            id: el.id || "",
                            kelas: (el.className || "").toString().slice(0, 40),
                            transform: c.transform.slice(0, 50),
                            position: c.position
                        });
                    }
                    el = el.parentElement;
                }

                return {
                    ada: true,
                    popup: {
                        kiri: Math.round(r.left), atas: Math.round(r.top),
                        lebar: Math.round(r.width), tinggi: Math.round(r.height),
                        keluarKiri: r.left < 0,
                        keluarKanan: r.right > window.innerWidth,
                        posisi: cs.position,
                        transform: cs.transform,
                        maxWidth: cs.maxWidth, width: cs.width,
                        padding: cs.padding
                    },
                    container: {
                        posisi: csKont.position || "",
                        display: csKont.display || "",
                        lebar: csKont.width || "",
                        padding: csKont.padding || "",
                        alignItems: csKont.alignItems || "",
                        justifyContent: csKont.justifyContent || ""
                    },
                    judul: judul ? {
                        teks: judul.textContent.trim(),
                        lebar: Math.round(judul.getBoundingClientRect().width),
                        // Terpotong? teks yang tampak < teks sebenarnya
                        terpotong: judul.scrollWidth > judul.clientWidth + 2,
                        overflow: getComputedStyle(judul).overflow,
                        whiteSpace: getComputedStyle(judul).whiteSpace,
                        fontSize: getComputedStyle(judul).fontSize
                    } : null,
                    isi: isi ? {
                        teks: isi.textContent.replace(/\s+/g, " ").trim().slice(0, 80),
                        lebar: Math.round(isi.getBoundingClientRect().width),
                        terpotong: isi.scrollWidth > isi.clientWidth + 2,
                        overflow: getComputedStyle(isi).overflow
                    } : null,
                    berTransform,
                    lebarLayar: window.innerWidth
                };
            });

            if (!m.ada) { console.log("    dialog tidak terbuka"); await page.close(); continue; }

            console.log(`\n  ── KOTAK DIALOG ──`);
            console.log(`     posisi    : kiri ${m.popup.kiri}px, atas ${m.popup.atas}px`);
            console.log(`     ukuran    : ${m.popup.lebar}x${m.popup.tinggi}px   (layar ${m.lebarLayar}px)`);
            console.log(`     position  : ${m.popup.posisi}   transform: ${m.popup.transform}`);
            console.log(`     max-width : ${m.popup.maxWidth}   width: ${m.popup.width}`);
            console.log(`     KELUAR KIRI : ${m.popup.keluarKiri ? "❌ YA" : "✅ tidak"}`);
            console.log(`     KELUAR KANAN: ${m.popup.keluarKanan ? "❌ YA" : "✅ tidak"}`);

            console.log(`\n  ── WADAH (.swal2-container) ──`);
            console.log(`     position: ${m.container.posisi}  display: ${m.container.display}`);
            console.log(`     width: ${m.container.lebar}  padding: ${m.container.padding}`);
            console.log(`     align-items: ${m.container.alignItems}  justify-content: ${m.container.justifyContent}`);

            if (m.judul) {
                console.log(`\n  ── JUDUL ──`);
                console.log(`     teks     : "${m.judul.teks}"`);
                console.log(`     lebar    : ${m.judul.lebar}px   font: ${m.judul.fontSize}`);
                console.log(`     terpotong: ${m.judul.terpotong ? "❌ YA" : "✅ tidak"}   overflow: ${m.judul.overflow}  white-space: ${m.judul.whiteSpace}`);
            }
            if (m.isi) {
                console.log(`\n  ── ISI ──`);
                console.log(`     teks     : "${m.isi.teks}"`);
                console.log(`     lebar    : ${m.isi.lebar}px`);
                console.log(`     terpotong: ${m.isi.terpotong ? "❌ YA" : "✅ tidak"}   overflow: ${m.isi.overflow}`);
            }

            console.log(`\n  ── WADAH INDUK BER-TRANSFORM (penyebab klasik) ──`);
            if (!m.berTransform.length) console.log(`     ✅ tidak ada`);
            else m.berTransform.forEach((t) => console.log(`     ⚠️  <${t.tag}${t.id ? " id=" + t.id : ""} class="${t.kelas}">  transform: ${t.transform}  position: ${t.position}`));

            await page.screenshot({ path: `tmp/DIALOG-${ukuran.n}.png` });
            console.log(`\n     📸 tmp/DIALOG-${ukuran.n}.png`);
            await page.close();
        }
    } finally {
        await browser.close();
        server.close();
    }
})().catch((e) => { console.log("  ❌ " + e.message); process.exit(1); });
