/**
 * Ukur masalah tampilan di langkah 2 pendaftaran:
 *  1. Teks yang terpotong / meluber dari wadahnya
 *  2. Apakah ada gulir horizontal (halaman lebih lebar dari layar)
 *  3. Tata letak di desktop DAN ponsel
 */
"use strict";

const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");

const LEBAR = [
    { nama: "ponsel", w: 390, h: 844 },
    { nama: "tablet", w: 768, h: 1024 },
    { nama: "desktop", w: 1440, h: 900 }
];

(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new", args: ["--no-sandbox"]
    });

    for (const ukuran of LEBAR) {
        const p = await b.newPage();
        await p.setViewport({ width: ukuran.w, height: ukuran.h });
        await p.goto("https://nexshop.cloud/portal-reseller.html", { waitUntil: "networkidle2", timeout: 60000 });
        await p.waitForFunction(() => typeof window.prTampil === "function", { timeout: 20000 });
        await new Promise((r) => setTimeout(r, 1200));

        await p.click("#tabBtnRegister");
        await new Promise((r) => setTimeout(r, 700));
        await p.evaluate(() => {
            const isi = (id, v) => { const e = document.getElementById(id); if (e) { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); } };
            isi("regEmail", "uji@contoh.com");
            isi("regPassword", "UjiKyc12345!");
            isi("regPassword2", "UjiKyc12345!");
            isi("regFullname", "Nama Uji");
            isi("regWhatsapp", "081234567890");
            isi("regNik", "1234567890123456");
            const k = document.querySelector(".channel-card");
            if (k) k.click();
        });
        await new Promise((r) => setTimeout(r, 500));
        await p.evaluate(() => { const t = document.getElementById("btnLanjutStep2"); if (t) t.click(); });
        await new Promise((r) => setTimeout(r, 1000));

        const h = await p.evaluate(() => {
            const meluber = [];
            document.querySelectorAll("#regStep2 *").forEach((el) => {
                if (el.children.length > 0) return;
                if (!el.offsetParent && el.offsetHeight === 0) return;
                const r = el.getBoundingClientRect();
                if (r.width === 0) return;
                // Teks meluber: isi lebih lebar dari kotaknya
                if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) {
                    meluber.push({
                        tag: el.tagName.toLowerCase(),
                        kelas: (el.className || "").toString().slice(0, 32),
                        teks: el.textContent.trim().slice(0, 40),
                        isi: el.scrollWidth, kotak: el.clientWidth
                    });
                }
                // Keluar dari layar
                if (r.right > window.innerWidth + 2 || r.left < -2) {
                    meluber.push({
                        tag: el.tagName.toLowerCase(),
                        kelas: (el.className || "").toString().slice(0, 32),
                        teks: el.textContent.trim().slice(0, 30),
                        keluar: Math.round(r.right - window.innerWidth)
                    });
                }
            });
            return {
                gulirHorizontal: document.documentElement.scrollWidth > window.innerWidth + 2,
                lebarDokumen: document.documentElement.scrollWidth,
                lebarLayar: window.innerWidth,
                meluber: meluber.slice(0, 12),
                jumlahMeluber: meluber.length
            };
        });

        console.log(`\n  ══ ${ukuran.nama} (${ukuran.w}px) ══`);
        console.log(`  gulir horizontal: ${h.gulirHorizontal ? "ADA" : "tidak"} (dokumen ${h.lebarDokumen} vs layar ${h.lebarLayar})`);
        console.log(`  elemen bermasalah: ${h.jumlahMeluber}`);
        h.meluber.forEach((m) => console.log(`    - <${m.tag}> ${m.kelas} | "${m.teks}" | ${m.isi || ""}${m.kotak || ""}${m.keluar || ""}`));

        await p.screenshot({ path: `tmp/step2-${ukuran.nama}.png`, fullPage: false });
        await p.close();
    }

    await b.close();
})();
