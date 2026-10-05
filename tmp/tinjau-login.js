/**
 * Tinjau halaman login utama: turnstile, warna, tata letak.
 * Ditulis ke berkas karena inline -e sering tersandung kutip.
 */
"use strict";

const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");

(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new",
        args: ["--no-sandbox"]
    });

    for (const u of [{ n: "hp", w: 390, h: 844 }, { n: "desktop", w: 1440, h: 900 }]) {
        const p = await b.newPage();
        await p.setCacheEnabled(false);
        await p.setViewport({ width: u.w, height: u.h });
        const log = [];
        p.on("console", (m) => log.push(m.type() + ": " + m.text().slice(0, 110)));
        p.on("requestfailed", (r) => log.push("GAGAL: " + r.url().slice(0, 70)));

        try {
            await p.goto("https://nexshop.cloud/login", { waitUntil: "networkidle2", timeout: 120000 });
        } catch (e) {
            console.log("  catatan muat:", e.message.slice(0, 50));
        }
        await new Promise((r) => setTimeout(r, 5000));

        const h = await p.evaluate(() => {
            const c = document.getElementById("publicLoginTurnstile");
            const s = document.getElementById("publicLoginTurnstileStatus");
            const r = c ? c.getBoundingClientRect() : null;
            const kartu = document.querySelector(".public-login-card");
            const kr = kartu ? kartu.getBoundingClientRect() : null;
            const bodyBg = getComputedStyle(document.body).backgroundColor;
            const kartuBg = kartu ? getComputedStyle(kartu).backgroundColor : null;
            return {
                url: location.pathname,
                tema: document.documentElement.getAttribute("data-theme") || document.documentElement.className || "(kosong)",
                bodyBg, kartuBg,
                turnstile: c ? {
                    hidden: c.hidden,
                    display: getComputedStyle(c).display,
                    tinggi: r ? Math.round(r.height) : 0,
                    iframe: c.querySelectorAll("iframe").length,
                    anak: c.children.length
                } : "TIDAK ADA",
                status: s ? { teks: s.textContent.trim().slice(0, 90), hidden: s.hidden } : null,
                kartu: kr ? { lebar: Math.round(kr.width), kiri: Math.round(kr.left) } : null,
                dokW: document.documentElement.scrollWidth,
                layar: window.innerWidth,
                turnstileGlobal: typeof window.turnstile,
                // hitung warna berbeda di kartu (deteksi terlalu colorfull)
                warnaUnik: (() => {
                    const set = new Set();
                    document.querySelectorAll(".public-login-card *").forEach((el) => {
                        const cs = getComputedStyle(el);
                        set.add(cs.color);
                        set.add(cs.backgroundColor);
                        if (cs.backgroundImage !== "none") set.add(cs.backgroundImage.slice(0, 40));
                    });
                    return set.size;
                })()
            };
        });

        console.log(`\n  ── ${u.n} (${u.w}px) ──`);
        console.log("   url=" + h.url + " | tema=" + h.tema + " | dokumen " + h.dokW + "/" + h.layar);
        console.log("   body bg=" + h.bodyBg + " | kartu bg=" + h.kartuBg);
        console.log("   kartu: " + JSON.stringify(h.kartu) + " | warna unik di kartu: " + h.warnaUnik);
        console.log("   turnstile: " + JSON.stringify(h.turnstile) + " | window.turnstile=" + h.turnstileGlobal);
        console.log("   status: " + JSON.stringify(h.status));

        try {
            await p.screenshot({ path: "tmp/tinjau-login-" + u.n + ".png" });
            console.log("   tangkapan layar dibuat");
        } catch (e) {
            console.log("   tangkapan layar gagal: " + e.message.slice(0, 60));
        }
        if (log.length) {
            console.log("   log browser:");
            log.slice(0, 6).forEach((x) => console.log("     " + x));
        }
        await p.close();
    }
    await b.close();
})();
