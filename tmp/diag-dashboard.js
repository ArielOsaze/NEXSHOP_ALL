/**
 * Diagnosa dashboard: apa yang terlihat tanpa menggulir, dan apa yang salah.
 */
"use strict";

const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");

(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new",
        args: ["--no-sandbox"]
    });

    for (const u of [{ n: "desktop", w: 1440, h: 900 }, { n: "hp", w: 390, h: 844 }]) {
        const p = await b.newPage();
        await p.setCacheEnabled(false);
        await p.setViewport({ width: u.w, height: u.h });
        await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 60000 });
        await p.waitForFunction(() => typeof window.switchConsoleView === "function", { timeout: 25000 });
        await new Promise((r) => setTimeout(r, 2000));
        await p.evaluate(() => {
            prSembunyi("sectionAuth");
            prTampil(document.getElementById("sectionDashboard"), "flex");
            switchConsoleView("view-dashboard");
        });
        await new Promise((r) => setTimeout(r, 3500));

        const h = await p.evaluate(() => {
            const layar = window.innerHeight;
            const topbar = document.querySelector(".tv-portal-topbar");
            const widgets = document.querySelector(".tv-top-widgets-grid");
            const main = document.querySelector(".tv-main-grid-row");
            const chart = document.querySelector(".tv-chart-container");

            const kotak = (el) => {
                if (!el) return null;
                const r = el.getBoundingClientRect();
                const cs = getComputedStyle(el);
                return {
                    atas: Math.round(r.top), bawah: Math.round(r.bottom),
                    tinggi: Math.round(r.height), lebar: Math.round(r.width),
                    pos: cs.position, terlihat: r.top < layar && r.bottom > 0,
                    // berapa persen yang terlihat tanpa menggulir
                    persenTerlihat: r.height > 0
                        ? Math.round(Math.max(0, Math.min(r.bottom, layar) - Math.max(r.top, 0)) / r.height * 100)
                        : 0
                };
            };

            // berapa banyak yang terlihat tanpa menggulir sama sekali
            const semua = [];
            document.querySelectorAll("#view-dashboard > *, #view-dashboard .tv-section-card, #view-dashboard .tv-card-widget").forEach((el) => {
                const r = el.getBoundingClientRect();
                if (r.height < 20) return;
                const nama = el.id || (typeof el.className === "string" ? el.className.split(" ")[0] : el.tagName);
                semua.push({
                    nama: nama.slice(0, 34),
                    atas: Math.round(r.top),
                    tinggi: Math.round(r.height),
                    terlihatPenuh: r.bottom <= layar
                });
            });

            return {
                layar,
                tinggiDokumen: document.body.scrollHeight,
                topbar: kotak(topbar),
                widgets: kotak(widgets),
                main: kotak(main),
                chart: kotak(chart),
                bagian: semua.slice(0, 12),
                // apakah ada bagian yang sama sekali belum terlihat
                belumTerlihat: semua.filter((x) => x.atas >= layar).length,
                totalBagian: semua.length
            };
        });

        console.log(`\n  ══ ${u.n} (${u.w}x${u.h}) ══`);
        console.log(`   tinggi dokumen: ${h.tinggiDokumen}px (layar ${h.layar}px)`);
        console.log(`   topbar : ${JSON.stringify(h.topbar)}`);
        console.log(`   widgets: ${JSON.stringify(h.widgets)}`);
        console.log(`   main   : ${JSON.stringify(h.main)}`);
        console.log(`   chart  : ${JSON.stringify(h.chart)}`);
        console.log(`   bagian terlihat tanpa menggulir: ${h.totalBagian - h.belumTerlihat}/${h.totalBagian}`);
        console.log("   rincian bagian:");
        h.bagian.forEach((x) => {
            console.log(`     ${x.terlihatPenuh ? "OK " : "POTONG"} ${x.nama.padEnd(32)} atas=${String(x.atas).padStart(5)} tinggi=${String(x.tinggi).padStart(4)}`);
        });

        await p.screenshot({ path: `tmp/dash-diag-${u.n}.png` });
        await p.close();
    }
    await b.close();
})();
