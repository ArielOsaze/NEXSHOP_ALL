/*
  UJI: APAKAH SIDEBAR MENUTUPI DIALOG?
  ═══════════════════════════════════════════════════════════════════════

  FAKTA DARI GAMBAR PEMILIK TOKO:
    - Judul tampil "...8 produk?"  (hilang "Terapkan kode promo ke 1")
    - Isi tampil   "...n filter sekarang" (hilang bagian awal)
    - Di gambar lain, SIDEBAR terlihat di kiri, dan teks dialog mulai
      tepat di tepi kanan sidebar

  Artinya: bagian KIRI dialog tertutup sesuatu. Kalau dialog memang
  di tengah layar, yang bisa menutupinya hanya elemen ber-z-index LEBIH
  TINGGI yang berada di kiri -- yaitu SIDEBAR.

  KECURIGAAN UTAMA: z-index sidebar admin lebih tinggi daripada
  .swal2-container milik SweetAlert, jadi sidebar menimpa dialog.

  Skrip ini mengukur di BEBERAPA lebar layar:
    - posisi & lebar dialog
    - z-index sidebar, topbar, dan container dialog
    - apakah kotak sidebar BENAR-BENAR bertumpuk dengan kotak dialog
*/

const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const puppeteer = require(path.join(ROOT, "node_modules", "puppeteer-core"));
const fixture = require(path.join(ROOT, "regtest", "admin-redesign-fixture.js"));
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));

const LEBAR = [1920, 1440, 1280, 1100, 900, 768];

(async () => {
    const { server, base } = await fixture.startFixtureServer({ port: 0, role: "admin" });
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    try {
        for (const w of LEBAR) {
            const page = await browser.newPage();
            await page.setViewport({ width: w, height: 900 });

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

            const swalAda = await page.evaluate(() => typeof Swal !== "undefined");
            if (!swalAda) { console.log(`\n  ${w}px: SweetAlert tidak termuat`); await page.close(); continue; }

            await page.evaluate(() => {
                Swal.fire({
                    title: "Terapkan kode promo ke 18 produk?",
                    html: `<div class="text-start small">Berlaku untuk <b>semua produk</b> yang cocok dengan filter sekarang, bukan cuma yang tampil di halaman ini.</div>`,
                    icon: "warning", showCancelButton: true,
                    confirmButtonText: "Terapkan", cancelButtonText: "Batal"
                });
            });
            await new Promise((r) => setTimeout(r, 1800));

            const r = await page.evaluate(() => {
                const pop = document.querySelector(".swal2-popup");
                const kont = document.querySelector(".swal2-container");
                if (!pop || !kont) return { ada: false };

                const rp = pop.getBoundingClientRect();
                const zKont = parseInt(getComputedStyle(kont).zIndex) || 0;

                // Cari SEMUA elemen ber-z-index tinggi di halaman
                const tinggi = [];
                document.querySelectorAll("*").forEach((el) => {
                    const cs = getComputedStyle(el);
                    const z = parseInt(cs.zIndex);
                    if (!isNaN(z) && z >= zKont && cs.position !== "static") {
                        const r2 = el.getBoundingClientRect();
                        if (r2.width > 40 && r2.height > 40) {
                            tinggi.push({
                                tag: el.tagName.toLowerCase(),
                                id: el.id || "",
                                kelas: (el.className || "").toString().trim().split(/\s+/).slice(0, 3).join(" ").slice(0, 44),
                                z,
                                posisi: cs.position,
                                kotak: { kiri: Math.round(r2.left), atas: Math.round(r2.top), lebar: Math.round(r2.width), tinggi: Math.round(r2.height) },
                                // Apakah kotaknya bertumpuk dengan dialog?
                                tumpuk: !(r2.right < rp.left || r2.left > rp.right || r2.bottom < rp.top || r2.top > rp.bottom)
                            });
                        }
                    }
                });
                tinggi.sort((a, b) => b.z - a.z);

                // Cek elemen mana yang BENAR-BENAR berada di atas titik tengah-kiri dialog
                const titikX = Math.round(rp.left + 20);
                const titikY = Math.round(rp.top + rp.height / 2);
                const atasDialog = document.elementFromPoint(titikX, titikY);

                return {
                    ada: true,
                    layar: window.innerWidth,
                    dialog: { kiri: Math.round(rp.left), lebar: Math.round(rp.width), tinggi: Math.round(rp.height) },
                    zKontainer: zKont,
                    tinggi: tinggi.slice(0, 8),
                    titikUji: { x: titikX, y: titikY },
                    elemenDiAtasDialog: atasDialog ? {
                        tag: atasDialog.tagName.toLowerCase(),
                        id: atasDialog.id || "",
                        kelas: (atasDialog.className || "").toString().trim().split(/\s+/).slice(0, 3).join(" ").slice(0, 46),
                        // Apakah ini bagian dari dialog atau BUKAN?
                        bagianDialog: !!atasDialog.closest(".swal2-container")
                    } : null
                };
            });

            if (!r.ada) { console.log(`\n  ${w}px: dialog tidak terbuka`); await page.close(); continue; }

            const tengah = Math.round((r.layar - r.dialog.lebar) / 2);
            console.log(`\n  ═══════════════════════════════════════════════════════`);
            console.log(`  LAYAR ${r.layar}px`);
            console.log(`  ═══════════════════════════════════════════════════════`);
            console.log(`     dialog     : kiri ${r.dialog.kiri}px, lebar ${r.dialog.lebar}px (tengah ideal ${tengah}px)`);
            console.log(`     z-container: ${r.zKontainer}`);

            if (r.elemenDiAtasDialog && !r.elemenDiAtasDialog.bagianDialog) {
                console.log(`\n     ❌ DI ATAS DIALOG ADA ELEMEN LAIN:`);
                console.log(`        <${r.elemenDiAtasDialog.tag}${r.elemenDiAtasDialog.id ? " id=" + r.elemenDiAtasDialog.id : ""} class="${r.elemenDiAtasDialog.kelas}">`);
                console.log(`        -> elemen ini MENUTUPI dialog`);
            } else if (r.elemenDiAtasDialog) {
                console.log(`\n     ✅ di atas dialog: bagian dialog sendiri (${r.elemenDiAtasDialog.kelas || r.elemenDiAtasDialog.tag})`);
            }

            const menumpuk = (r.tinggi || []).filter((t) => t.tumpuk);
            if (menumpuk.length) {
                console.log(`\n     ⚠️  ELEMEN BER-Z-INDEX TINGGI YANG BERTUMPUK DENGAN DIALOG:`);
                menumpuk.slice(0, 5).forEach((t) => {
                    console.log(`        z=${String(t.z).padStart(5)}  <${t.tag}${t.id ? " id=" + t.id : ""} class="${t.kelas}">`);
                    console.log(`                 posisi=${t.posisi}  kotak: kiri ${t.kotak.kiri}, lebar ${t.kotak.lebar}, tinggi ${t.kotak.tinggi}`);
                });
            }

            await page.close();
        }
    } finally {
        await browser.close();
        server.close();
    }
})().catch((e) => { console.log("  ❌ " + e.message); process.exit(1); });
