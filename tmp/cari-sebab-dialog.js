/*
  CARI SEBAB DIALOG TIDAK DI TENGAH
  ═══════════════════════════════════════════════════════════════════════

  SUDAH DIKETAHUI (diukur):
    - Dialog muncul di kiri layar, bukan di tengah
    - Judul & isi TIDAK terpotong (teksnya utuh)
    - Yang bergeser adalah KOTAK DIALOGNYA

  Jadi masalahnya bukan di teks, tapi di PENEMPATAN kotak dialog.
  SweetAlert menaruh dialog di tengah lewat `.swal2-container` yang
  `position: fixed` + `display: grid`, lalu popup-nya diletakkan di
  area tengah grid itu.

  Kalau ada CSS lain yang mengubah `display` atau `grid-template-*` pada
  container, popup-nya tidak lagi di tengah -- persis gejala ini.

  Skrip ini:
    1. Membaca SEMUA nilai terhitung yang relevan pada .swal2-container
    2. Mencari aturan CSS mana (dari berkas mana) yang menetapkan
       properti penempatan itu
    3. Membandingkan dengan nilai standar SweetAlert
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
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    await page.evaluateOnNewDocument(() => {
        sessionStorage.setItem("nexshop-admin-token", "fixture-only");
        sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
    });

    const cssDimuat = [];
    page.on("response", (r) => { if (/\.css/.test(r.url())) cssDimuat.push(r.url().split("/").pop().slice(0, 40)); });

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

    await page.evaluate(() => {
        Swal.fire({
            title: "Terapkan kode promo ke 18 produk?",
            html: `<div class="text-start small">Berlaku untuk <b>semua produk</b> yang cocok dengan filter sekarang.</div>`,
            icon: "warning", showCancelButton: true,
            confirmButtonText: "Terapkan", cancelButtonText: "Batal"
        });
    });
    await new Promise((r) => setTimeout(r, 2000));

    const r = await page.evaluate(() => {
        const kont = document.querySelector(".swal2-container");
        const pop = document.querySelector(".swal2-popup");
        if (!kont || !pop) return { ada: false };
        const ck = getComputedStyle(kont);
        const cp = getComputedStyle(pop);
        const rk = kont.getBoundingClientRect();
        const rp = pop.getBoundingClientRect();

        // Kumpulkan SEMUA aturan CSS yang menyentuh .swal2-container
        const aturan = [];
        for (const lembar of document.styleSheets) {
            let daftar;
            try { daftar = lembar.cssRules; } catch (e) { continue; }   // lembar lintas-origin
            if (!daftar) continue;
            const nama = (lembar.href || "inline").split("/").pop().slice(0, 40);
            const telusuri = (aturan2) => {
                for (const a of aturan2) {
                    if (a.cssRules) { telusuri(a.cssRules); continue; }
                    if (!a.selectorText) continue;
                    if (/swal2-container|swal2-popup/.test(a.selectorText)) {
                        const t = a.style.cssText || "";
                        if (/position|display|grid|inset|top|left|width|padding|place|margin|justify|align/.test(t)) {
                            aturan.push({ dari: nama, selektor: a.selectorText.slice(0, 70), gaya: t.slice(0, 190) });
                        }
                    }
                }
            };
            telusuri(daftar);
        }
        return {
            ada: true,
            container: {
                posisi: ck.position, display: ck.display, inset: ck.inset,
                top: ck.top, left: ck.left, right: ck.right, bottom: ck.bottom,
                lebar: ck.width, tinggi: ck.height,
                gridTemplateAreas: ck.gridTemplateAreas,
                gridTemplateColumns: ck.gridTemplateColumns,
                gridTemplateRows: ck.gridTemplateRows,
                placeItems: ck.placeItems, placeContent: ck.placeContent,
                padding: ck.padding, margin: ck.margin,
                kotak: { kiri: Math.round(rk.left), atas: Math.round(rk.top), lebar: Math.round(rk.width), tinggi: Math.round(rk.height) }
            },
            popup: {
                gridArea: cp.gridArea, gridColumn: cp.gridColumn, gridRow: cp.gridRow,
                alignSelf: cp.alignSelf, justifySelf: cp.justifySelf,
                margin: cp.margin, width: cp.width, maxWidth: cp.maxWidth,
                kotak: { kiri: Math.round(rp.left), atas: Math.round(rp.top), lebar: Math.round(rp.width), tinggi: Math.round(rp.height) }
            },
            layar: { lebar: window.innerWidth, tinggi: window.innerHeight },
            aturan: aturan.slice(0, 14)
        };
    });

    if (!r.ada) { console.log("  dialog tidak terbuka"); await browser.close(); server.close(); return; }

    console.log(`\n  ═══ POSISI NYATA ═══`);
    console.log(`     layar          : ${r.layar.lebar}x${r.layar.tinggi}`);
    console.log(`     kotak dialog   : kiri ${r.popup.kotak.kiri}px, lebar ${r.popup.kotak.lebar}px`);
    const tengahSeharusnya = Math.round((r.layar.lebar - r.popup.kotak.lebar) / 2);
    console.log(`     tengah seharusnya: ${tengahSeharusnya}px`);
    const geser = r.popup.kotak.kiri - tengahSeharusnya;
    console.log(`     GESER          : ${geser > 0 ? "+" : ""}${geser}px   ${Math.abs(geser) < 5 ? "✅ di tengah" : "❌ TIDAK DI TENGAH"}`);

    console.log(`\n  ═══ .swal2-container (nilai terhitung) ═══`);
    Object.entries(r.container).forEach(([k, v]) => {
        if (k === "kotak") return;
        console.log(`     ${k.padEnd(20)}: ${String(v).slice(0, 72)}`);
    });

    console.log(`\n  ═══ .swal2-popup (nilai terhitung) ═══`);
    Object.entries(r.popup).forEach(([k, v]) => {
        if (k === "kotak") return;
        console.log(`     ${k.padEnd(20)}: ${String(v).slice(0, 72)}`);
    });

    console.log(`\n  ═══ ATURAN CSS YANG MENYENTUH .swal2-* ═══`);
    if (!r.aturan.length) console.log(`     (tidak ada aturan yang cocok)`);
    else r.aturan.forEach((a) => {
        console.log(`\n     [${a.dari}]  ${a.selektor}`);
        console.log(`        ${a.gaya}`);
    });

    console.log(`\n  ═══ BERKAS CSS YANG DIMUAT ═══`);
    console.log(`     ${[...new Set(cssDimuat)].join(", ").slice(0, 200)}`);

    await browser.close();
    server.close();
})().catch((e) => { console.log("  ❌ " + e.message); process.exit(1); });
