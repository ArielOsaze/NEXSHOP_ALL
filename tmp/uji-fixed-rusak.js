/*
  UJI: APAKAH position:fixed DIALOG RUSAK KARENA PROPERTI DI body/html?
  ═══════════════════════════════════════════════════════════════════════

  ATURAN CSS YANG SERING TERLUPAKAN:

  Kalau sebuah elemen punya `position: fixed`, ia menempel ke LAYAR. TAPI
  kalau SALAH SATU wadah induknya punya salah satu properti ini:
      transform · filter · backdrop-filter · perspective · will-change ·
      contain (paint/layout/strict/content)
  ...maka `position: fixed` TIDAK lagi menempel ke layar -- ia menempel ke
  wadah induk itu. Akibatnya dialog bisa tergeser jauh dari tengah.

  SweetAlert menempelkan dialognya ke <body>. Jadi kalau <body> atau <html>
  punya salah satu properti di atas, dialognya akan salah tempat.

  GEJALA YANG COCOK DENGAN LAPORAN PEMILIK TOKO:
    - Dialog muncul bergeser ke kiri (tidak di tengah)
    - Sebagian teks terlihat terpotong

  Skrip ini memeriksa body, html, dan SEMUA wadah induk dialog untuk
  properti-properti itu.
*/

const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const puppeteer = require(path.join(ROOT, "node_modules", "puppeteer-core"));
const fixture = require(path.join(ROOT, "regtest", "admin-redesign-fixture.js"));
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));

const PROPERTI = ["transform", "filter", "backdropFilter", "perspective", "willChange", "contain", "overflow", "overflowX", "position", "width", "maxWidth"];

(async () => {
    const { server, base } = await fixture.startFixtureServer({ port: 0, role: "admin" });
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 900 });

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
        await new Promise((r) => setTimeout(r, 5000));

        // ── 1. Periksa body & html SEBELUM dialog dibuka ──
        console.log(`\n  ═══ SEBELUM DIALOG DIBUKA ═══\n`);
        const sebelum = await page.evaluate((props) => {
            const baca = (el, nama) => {
                const cs = getComputedStyle(el);
                const keluar = { nama };
                props.forEach((p) => { keluar[p] = cs[p]; });
                keluar.scrollWidth = el.scrollWidth;
                keluar.clientWidth = el.clientWidth;
                return keluar;
            };
            return {
                html: baca(document.documentElement, "html"),
                body: baca(document.body, "body"),
                // Apakah halaman bisa digulir mendatar?
                bisaGulirMendatar: document.documentElement.scrollWidth > document.documentElement.clientWidth,
                lebarGulir: document.documentElement.scrollWidth,
                lebarTampak: document.documentElement.clientWidth
            };
        }, PROPERTI);

        for (const nama of ["html", "body"]) {
            const d = sebelum[nama];
            console.log(`  ── <${nama}> ──`);
            PROPERTI.forEach((p) => {
                const v = String(d[p]);
                const bahaya = ["transform", "filter", "backdropFilter", "perspective", "willChange", "contain"].includes(p) && v !== "none" && v !== "auto" && v !== "";
                if (v && v !== "none" && v !== "normal" && v !== "auto") {
                    console.log(`     ${bahaya ? "⚠️ " : "   "} ${p.padEnd(16)}: ${v.slice(0, 70)}`);
                }
            });
        }
        console.log(`\n  ── GULIR MENDATAR ──`);
        console.log(`     scrollWidth : ${sebelum.lebarGulir}px`);
        console.log(`     clientWidth : ${sebelum.lebarTampak}px`);
        console.log(`     ${sebelum.bisaGulirMendatar ? "❌ HALAMAN BISA DIGULIR MENDATAR (lebar " + (sebelum.lebarGulir - sebelum.lebarTampak) + "px berlebih)" : "✅ tidak ada gulir mendatar"}`);

        // ── 2. Buka dialog & periksa ulang ──
        await page.evaluate(() => {
            Swal.fire({
                title: "Terapkan kode promo ke 18 produk?",
                html: `<div class="text-start small">Berlaku untuk <b>semua produk</b> yang cocok dengan filter sekarang, bukan cuma yang tampil di halaman ini.</div>`,
                icon: "warning", showCancelButton: true,
                confirmButtonText: "Terapkan", cancelButtonText: "Batal"
            });
        });
        await new Promise((r) => setTimeout(r, 2000));

        console.log(`\n  ═══ SETELAH DIALOG DIBUKA ═══\n`);
        const sesudah = await page.evaluate((props) => {
            const kont = document.querySelector(".swal2-container");
            const pop = document.querySelector(".swal2-popup");
            if (!kont || !pop) return { ada: false };

            // Telusuri SEMUA induk dialog, cari properti berbahaya
            const berbahaya = [];
            let el = kont;
            while (el) {
                const cs = getComputedStyle(el);
                const masalah = [];
                ["transform", "filter", "backdropFilter", "perspective", "willChange", "contain"].forEach((p) => {
                    const v = cs[p];
                    if (v && v !== "none" && v !== "auto" && v !== "normal") masalah.push(`${p}=${v.slice(0, 40)}`);
                });
                if (masalah.length) {
                    berbahaya.push({
                        tag: el.tagName.toLowerCase(),
                        id: el.id || "",
                        kelas: (el.className || "").toString().trim().split(/\s+/).slice(0, 3).join(" ").slice(0, 40),
                        masalah
                    });
                }
                el = el.parentElement;
            }

            const rp = pop.getBoundingClientRect();
            const rk = kont.getBoundingClientRect();
            return {
                ada: true,
                berbahaya,
                dialog: { kiri: Math.round(rp.left), lebar: Math.round(rp.width), atas: Math.round(rp.top) },
                container: { kiri: Math.round(rk.left), lebar: Math.round(rk.width) },
                layar: window.innerWidth,
                // Apakah posisi fixed benar-benar menempel ke layar?
                // Kalau container.left != 0 atau lebarnya != layar, berarti RUSAK
                fixedRusak: Math.abs(rk.left) > 1 || Math.abs(rk.width - window.innerWidth) > 1
            };
        }, PROPERTI);

        if (!sesudah.ada) { console.log("     dialog tidak terbuka"); }
        else {
            const tengahIdeal = Math.round((sesudah.layar - sesudah.dialog.lebar) / 2);
            console.log(`  ── KOTAK DIALOG ──`);
            console.log(`     dialog   : kiri ${sesudah.dialog.kiri}px  lebar ${sesudah.dialog.lebar}px`);
            console.log(`     tengah ideal: ${tengahIdeal}px`);
            console.log(`     GESER    : ${sesudah.dialog.kiri - tengahIdeal}px`);
            console.log(`\n  ── .swal2-container ──`);
            console.log(`     kiri ${sesudah.container.kiri}px  lebar ${sesudah.container.lebar}px  (layar ${sesudah.layar}px)`);
            console.log(`     ${sesudah.fixedRusak ? "❌ position:fixed RUSAK -- container tidak menempel ke layar" : "✅ position:fixed benar (menempel ke layar)"}`);

            console.log(`\n  ── WADAH INDUK BER-PROPERTI BERBAHAYA ──`);
            if (!sesudah.berbahaya.length) console.log(`     ✅ tidak ada (position:fixed seharusnya aman)`);
            else sesudah.berbahaya.forEach((b) =>
                console.log(`     ⚠️  <${b.tag}${b.id ? " id=" + b.id : ""} class="${b.kelas}">  ${b.masalah.join(" · ")}`));
        }

        await browser.close();
        server.close();
    } catch (e) {
        await browser.close();
        server.close();
        throw e;
    }
})().catch((e) => { console.log("  ❌ " + e.message); process.exit(1); });
