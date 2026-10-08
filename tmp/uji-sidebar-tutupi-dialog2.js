/*
  UJI: APAKAH SIDEBAR MENUTUPI DIALOG DI LAYAR SEMPIT?
  ═══════════════════════════════════════════════════════════════════════

  PETUNJUK DARI GAMBAR PEMILIK TOKO (diukur dari pikselnya):
    - Gambar 3 ukurannya 666x272 px -- LAYAR SEMPIT
    - Di gambar itu SIDEBAR terlihat di kiri (x=0 sampai ~233)
    - Teks dialog mulai di x=238, dan bagian AWALNYA HILANG:
        "...8 produk?"        (seharusnya "Terapkan kode promo ke 18 produk?")
        "...n filter sekarang" (seharusnya "Berlaku untuk semua produk ... filter sekarang")

  DUGAAAN:
    Dialog SweetAlert lebarnya 512px dan diposisikan DI TENGAH LAYAR.
    Di layar 666px, tengah layar = (666-512)/2 = 77px.
    Tapi sidebar menempati 0-233px.
    Jadi dialog MULAI di 77px -- yaitu DI BELAKANG sidebar.
    Kalau sidebar lebih tinggi z-index-nya, bagian kiri dialog TERTUTUP.

  Inilah sebabnya di layar lebar (sandbox 1440px) dialog tampak normal,
  tapi di layar sempit (layar pemilik toko) terlihat terpotong.

  Skrip ini menguji banyak lebar layar dan melaporkan:
    - posisi & lebar dialog
    - lebar sidebar
    - berapa piksel dialog yang TERTUTUP sidebar
    - z-index keduanya
*/

const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const puppeteer = require(path.join(ROOT, "node_modules", "puppeteer-core"));
const fixture = require(path.join(ROOT, "regtest", "admin-redesign-fixture.js"));
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));

const LEBAR = [1920, 1600, 1440, 1280, 1100, 992, 900, 820, 768, 700, 666, 600];

(async () => {
    const { server, base } = await fixture.startFixtureServer({ port: 0, role: "admin" });
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    try {
        console.log(`\n  ════════════════════════════════════════════════════════════════════════`);
        console.log(`  APAKAH SIDEBAR MENUTUPI DIALOG?`);
        console.log(`  ════════════════════════════════════════════════════════════════════════\n`);
        console.log(`  ${"lebar".padEnd(7)} ${"sidebar".padEnd(18)} ${"dialog".padEnd(22)} ${"tertutup".padEnd(20)} z-index`);
        console.log(`  ${"─".repeat(7)} ${"─".repeat(18)} ${"─".repeat(22)} ${"─".repeat(20)} ${"─".repeat(16)}`);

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
            await new Promise((r) => setTimeout(r, 3500));

            const swalAda = await page.evaluate(() => typeof Swal !== "undefined");
            if (!swalAda) { console.log(`  ${String(w).padEnd(7)} SweetAlert tidak termuat`); await page.close(); continue; }

            await page.evaluate(() => {
                Swal.fire({
                    title: "Terapkan kode promo ke 18 produk?",
                    html: `<div class="text-start small">Berlaku untuk <b>semua produk</b> yang cocok dengan filter sekarang.</div>`,
                    icon: "warning", showCancelButton: true,
                    confirmButtonText: "Terapkan", cancelButtonText: "Batal"
                });
            });
            await new Promise((r) => setTimeout(r, 1600));

            const m = await page.evaluate(() => {
                const pop = document.querySelector(".swal2-popup");
                const kont = document.querySelector(".swal2-container");
                if (!pop || !kont) return { ada: false };
                const rp = pop.getBoundingClientRect();

                // Cari elemen sidebar
                const kandidat = [".sidebar", "#sidebar", "aside", ".admin-sidebar", "[class*=sidebar]"];
                let sidebar = null;
                for (const sel of kandidat) {
                    const el = document.querySelector(sel);
                    if (el) {
                        const r = el.getBoundingClientRect();
                        if (r.width > 80 && r.height > 200) { sidebar = el; break; }
                    }
                }

                let info = null;
                if (sidebar) {
                    const rs = sidebar.getBoundingClientRect();
                    const cs = getComputedStyle(sidebar);
                    // Berapa piksel kiri dialog yang berada DI DALAM area sidebar?
                    const tumpangKiri = Math.max(0, Math.min(rp.right, rs.right) - Math.max(rp.left, rs.left));
                    // Apakah sidebar benar-benar MENUTUPI (z-index lebih tinggi & terlihat)?
                    const zSidebar = parseInt(cs.zIndex) || 0;
                    const zKont = parseInt(getComputedStyle(kont).zIndex) || 0;

                    // Uji nyata: elemen apa yang tampak di titik kiri dialog?
                    const titik = document.elementFromPoint(Math.round(rp.left + 15), Math.round(rp.top + rp.height / 2));
                    const tertutup = titik && !titik.closest(".swal2-container");

                    info = {
                        kelas: (sidebar.className || "").toString().trim().split(/\s+/).slice(0, 2).join(" ").slice(0, 24),
                        lebar: Math.round(rs.width),
                        zIndex: zSidebar,
                        zKont,
                        tumpangKiri: Math.round(tumpangKiri),
                        tertutup: !!tertutup,
                        elemenDiTitik: titik ? (titik.className || titik.tagName).toString().slice(0, 30) : "-"
                    };
                }

                return {
                    ada: true,
                    dialogKiri: Math.round(rp.left),
                    dialogLebar: Math.round(rp.width),
                    layar: window.innerWidth,
                    sidebar: info
                };
            });

            if (!m.ada) { console.log(`  ${String(w).padEnd(7)} dialog tidak terbuka`); await page.close(); continue; }

            const sisi = m.sidebar ? `lebar ${m.sidebar.lebar}px` : "(tidak ada)";
            const dlg = `kiri ${m.dialogKiri}px lbr ${m.dialogLebar}px`;
            let tt = "-";
            let zi = "-";
            let tanda = " ";
            if (m.sidebar) {
                tt = m.sidebar.tumpangKiri > 0 ? `${m.sidebar.tumpangKiri}px` : "0px";
                zi = `sidebar ${m.sidebar.zIndex} vs dialog ${m.sidebar.zKont}`;
                if (m.sidebar.tertutup) { tt += " ❌"; tanda = "❌"; }
                else if (m.sidebar.tumpangKiri > 0) { tt += " (di bawah dialog)"; }
                else { tt += " ✅"; }
            }
            console.log(`  ${String(w).padEnd(7)} ${sisi.padEnd(18)} ${dlg.padEnd(22)} ${tt.padEnd(20)} ${zi}`);

            await page.close();
        }

        console.log(`\n  Keterangan: "tertutup" = berapa piksel kiri dialog yang berada di area sidebar`);
        console.log(`  ❌ = sidebar BENAR-BENAR menutupi dialog (terbukti lewat elementFromPoint)`);
        console.log("");
    } finally {
        await browser.close();
        server.close();
    }
})().catch((e) => { console.log("  ❌ " + e.message); process.exit(1); });
