/**
 * Uji dengan CARA YANG BENAR: panggil switchConsoleView('view-dashboard')
 * seperti yang dilakukan aplikasi, bukan prTampil langsung.
 *
 * Uji sebelumnya memakai jalan pintas prTampil("sectionDashboard","flex")
 * yang TIDAK menjalankan alur normal: kelas "active" pada view-dashboard
 * tidak dipasang, dan renderDynamicChart untuk dashboard tidak dipanggil
 * lewat jalur itu. Jadi hasilnya tidak mewakili pemakaian nyata.
 */
"use strict";

const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");

const UKURAN = [
    { n: "ponsel", w: 390, h: 844 },
    { n: "tablet", w: 768, h: 1024 },
    { n: "desktop", w: 1440, h: 900 }
];

(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new",
        args: ["--no-sandbox"]
    });

    for (const u of UKURAN) {
        const p = await b.newPage();
        await p.setCacheEnabled(false);
        await p.setViewport({ width: u.w, height: u.h });
        await p.goto("https://nexshop.cloud/portal-reseller.html?nc=" + Date.now(), {
            waitUntil: "networkidle2", timeout: 60000
        });
        await p.waitForFunction(() => typeof window.switchConsoleView === "function", { timeout: 20000 });
        await new Promise((r) => setTimeout(r, 2000));

        // Alur yang sama dengan aplikasi: buka dashboard lalu pindah view
        const hasil = await p.evaluate(() => {
            const dash = document.getElementById("sectionDashboard");
            if (typeof window.prSembunyi === "function") prSembunyi("sectionAuth");
            if (typeof window.prTampil === "function") prTampil(dash, "flex");
            switchConsoleView("view-dashboard");
            return {
                viewAktif: (() => {
                    const v = document.getElementById("view-dashboard");
                    return v ? { kelas: v.className, display: getComputedStyle(v).display } : null;
                })()
            };
        });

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
                        kelas: (typeof el.className === "string" ? el.className : "(svg)").slice(0, 34),
                        kanan: Math.round(r.right)
                    });
                }
            });
            return {
                grafik: c ? {
                    canvasW: c.width,
                    canvasH: c.height,
                    tampilW: Math.round(c.getBoundingClientRect().width),
                    tampilH: Math.round(c.getBoundingClientRect().height)
                } : null,
                viewDisplay: (() => {
                    const v = document.getElementById("view-dashboard");
                    return v ? getComputedStyle(v).display : null;
                })(),
                dashTinggi: Math.round(document.getElementById("sectionDashboard").getBoundingClientRect().height),
                dokW: document.documentElement.scrollWidth,
                layar: W,
                keluar: keluar.slice(0, 6),
                jumlahKeluar: keluar.length
            };
        });

        console.log(`\n  ${u.n} (${u.w}px):`);
        console.log(`    view-dashboard display=${h.viewDisplay} | tinggi dashboard ${h.dashTinggi}px`);
        console.log(`    grafik: canvas ${h.grafik.canvasW}x${h.grafik.canvasH} | tampil ${h.grafik.tampilW}x${h.grafik.tampilH}`);
        console.log(`    dokumen ${h.dokW}/${h.layar} | elemen keluar: ${h.jumlahKeluar}`);
        h.keluar.forEach((e) => console.log(`      ${e.tag} ${e.id ? "#" + e.id : "." + e.kelas} kanan=${e.kanan}`));

        await p.screenshot({ path: `tmp/benar-${u.n}.png`, fullPage: false });
        await p.close();
    }
    await b.close();
})();
