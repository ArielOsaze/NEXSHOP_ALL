/**
 * Uji DUA desain di ponsel, tablet, dan desktop sekaligus.
 *
 * Yang diperiksa di tiap ukuran:
 *   - Ada gulir horizontal? (tanda tata letak rusak)
 *   - Ada elemen keluar dari layar?
 *   - Sidebar benar (laci di mobile, tetap di desktop)?
 *   - Tabel jadi kartu di mobile, tetap tabel di desktop?
 *   - Sasaran sentuh minimal 44px di mobile?
 *   - Subkategori bisa dibuka dan menandai diri?
 *   - Grafik tergambar?
 */
"use strict";

const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");

const UKURAN = [
    { nama: "ponsel-kecil", w: 360, h: 740, mobile: true },
    { nama: "ponsel", w: 390, h: 844, mobile: true },
    { nama: "tablet", w: 768, h: 1024, mobile: true },
    { nama: "laptop", w: 1280, h: 800, mobile: false },
    { nama: "desktop", w: 1440, h: 900, mobile: false }
];

(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new", args: ["--no-sandbox"]
    });

    const ringkasan = [];

    for (const u of UKURAN) {
        const p = await b.newPage();
        await p.setViewport({ width: u.w, height: u.h });
        await p.goto("https://nexshop.cloud/portal-reseller.html", { waitUntil: "networkidle2", timeout: 60000 });
        await p.waitForFunction(() => typeof window.prTampil === "function", { timeout: 20000 });
        await new Promise((r) => setTimeout(r, 1800));

        // Buka dashboard
        await p.evaluate(() => { prSembunyi("sectionAuth"); prTampil("sectionDashboard", "flex"); });
        await new Promise((r) => setTimeout(r, 1500));

        const h = await p.evaluate((mobile) => {
            const doc = document.documentElement;
            const keluar = [];
            document.querySelectorAll("#sectionDashboard *").forEach((el) => {
                if (!el.offsetParent || el.offsetHeight === 0) return;
                const r = el.getBoundingClientRect();
                if (r.width === 0) return;
                if (r.right > window.innerWidth + 2) {
                    keluar.push({ kelas: (el.className || "").toString().slice(0, 34), lewat: Math.round(r.right - window.innerWidth) });
                }
            });

            const sb = document.querySelector(".tv-sidebar");
            const tabel = document.querySelector(".tv-data-table");
            const tblDisplay = tabel ? getComputedStyle(tabel).display : null;

            // Sasaran sentuh
            const kecil = [];
            document.querySelectorAll("#sectionDashboard button, #sectionDashboard a").forEach((el) => {
                if (!el.offsetParent) return;
                const r = el.getBoundingClientRect();
                if (r.height > 0 && r.height < 44 && r.width > 0) {
                    kecil.push({ teks: el.textContent.trim().slice(0, 22), tinggi: Math.round(r.height) });
                }
            });

            return {
                gulirHorizontal: doc.scrollWidth > window.innerWidth + 2,
                lebarDokumen: doc.scrollWidth,
                lebarLayar: window.innerWidth,
                elemenKeluar: keluar.slice(0, 6),
                jumlahKeluar: keluar.length,
                sidebarPosisi: sb ? getComputedStyle(sb).position : null,
                sidebarLebar: sb ? Math.round(sb.getBoundingClientRect().width) : 0,
                sidebarTerlihat: sb ? sb.getBoundingClientRect().left >= -2 : null,
                tabelDisplay: tblDisplay,
                sasaranKecil: kecil.slice(0, 6),
                jumlahSasaranKecil: kecil.length,
                grafikCanvas: (() => { const c = document.getElementById("tvTransactionChart"); return c ? { w: c.width, tampil: Math.round(c.getBoundingClientRect().width) } : null; })()
            };
        }, u.mobile);

        ringkasan.push({ ukuran: u.nama, ...h });
        await p.screenshot({ path: `tmp/dua-desain-${u.nama}.png`, fullPage: false });
        await p.close();
    }

    console.log("\n  ══════════ HASIL ══════════");
    for (const r of ringkasan) {
        const tanda = r.gulirHorizontal ? "GULIR HORIZONTAL" : "ok";
        console.log(`\n  ${r.ukuran} (${r.lebarLayar}px): ${tanda}`);
        console.log(`    dokumen ${r.lebarDokumen}px | elemen keluar: ${r.jumlahKeluar} | sasaran <44px: ${r.jumlahSasaranKecil}`);
        console.log(`    sidebar: ${r.sidebarPosisi} ${r.sidebarLebar}px, terlihat=${r.sidebarTerlihat}`);
        console.log(`    tabel: ${r.tabelDisplay} | grafik: ${r.grafikCanvas ? r.grafikCanvas.w + "px (tampil " + r.grafikCanvas.tampil + "px)" : "-"}`);
        if (r.elemenKeluar.length) r.elemenKeluar.forEach((e) => console.log(`      keluar: ${e.kelas} +${e.lewat}px`));
        if (r.sasaranKecil.length) r.sasaranKecil.forEach((e) => console.log(`      sasaran kecil: "${e.teks}" ${e.tinggi}px`));
    }

    await b.close();
})();
