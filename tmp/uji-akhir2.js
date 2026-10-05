/**
 * Uji akhir: grafik + gulir horizontal + dua desain.
 * Sengaja pakai berkas agar tidak tersandung kutip bertingkat di shell.
 */
"use strict";

const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");

const UKURAN = [
    { n: "ponsel-kecil", w: 360, h: 740 },
    { n: "ponsel", w: 390, h: 844 },
    { n: "tablet", w: 768, h: 1024 },
    { n: "laptop", w: 1280, h: 800 },
    { n: "desktop", w: 1440, h: 900 }
];

(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new",
        args: ["--no-sandbox"]
    });

    console.log("");
    for (const u of UKURAN) {
        const p = await b.newPage();
        await p.setCacheEnabled(false);
        await p.setViewport({ width: u.w, height: u.h });
        await p.goto("https://nexshop.cloud/portal-reseller.html?nc=" + Date.now(), {
            waitUntil: "networkidle2", timeout: 60000
        });
        await p.waitForFunction(() => typeof window.prTampil === "function", { timeout: 20000 });
        await new Promise((r) => setTimeout(r, 2500));

        // Buka dashboard supaya grafik dan kartu benar-benar tampil
        await p.evaluate(() => { prSembunyi("sectionAuth"); prTampil("sectionDashboard", "flex"); });
        await new Promise((r) => setTimeout(r, 3500));

        const h = await p.evaluate(() => {
            const c = document.getElementById("tvTransactionChart");
            const W = window.innerWidth;
            const keluar = [];
            document.querySelectorAll("body *").forEach((el) => {
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0) return;
                if (r.right > W + 1) {
                    keluar.push({
                        tag: el.tagName.toLowerCase(),
                        id: el.id || "",
                        kelas: (el.className || "").toString().slice(0, 36),
                        kanan: Math.round(r.right)
                    });
                }
            });
            return {
                grafik: c ? {
                    canvasW: c.width,
                    canvasH: c.height,
                    tampilW: Math.round(c.getBoundingClientRect().width)
                } : null,
                dokW: document.documentElement.scrollWidth,
                layar: W,
                keluar: keluar.slice(0, 8),
                jumlahKeluar: keluar.length
            };
        });

        const gulir = h.dokW > h.layar + 2;
        console.log(`  ${u.n} (${u.w}px): ${gulir ? "GULIR HORIZONTAL" : "ok"}`);
        if (h.grafik) {
            console.log(`    grafik: canvas ${h.grafik.canvasW}x${h.grafik.canvasH}, tampil ${h.grafik.tampilW}px`);
        }
        console.log(`    dokumen ${h.dokW}/${h.layar} | elemen keluar: ${h.jumlahKeluar}`);
        h.keluar.forEach((e) => {
            const nama = e.id ? "#" + e.id : "." + e.kelas;
            console.log(`      ${e.tag} ${nama} kanan=${e.kanan}`);
        });

        await p.screenshot({ path: `tmp/akhir-${u.n}.png`, fullPage: false });
        await p.close();
    }
    await b.close();
})();
