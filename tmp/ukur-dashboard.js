/**
 * Ukur masalah nyata di dashboard portal reseller.
 * Membuktikan/menyanggah temuan vision dengan angka.
 */
"use strict";
const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");

(async () => {
    const b = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new", args: ["--no-sandbox"]
    });
    const p = await b.newPage();
    await p.setViewport({ width: 1440, height: 1000 });
    await p.goto("https://nexshop.cloud/portal-reseller.html", { waitUntil: "networkidle2", timeout: 60000 });
    await p.waitForFunction(() => typeof window.prTampil === "function", { timeout: 20000 });
    await new Promise((r) => setTimeout(r, 1500));

    const h = await p.evaluate(() => {
        prSembunyi("sectionAuth");
        prTampil("sectionDashboard", "flex");

        const ukur = (sel) => {
            const e = document.querySelector(sel);
            if (!e) return null;
            const r = e.getBoundingClientRect();
            const c = getComputedStyle(e);
            return {
                w: Math.round(r.width), h: Math.round(r.height),
                atas: Math.round(r.top), kiri: Math.round(r.left),
                gap: c.gap, padding: c.padding, margin: c.marginBottom,
                fontSize: c.fontSize, radius: c.borderRadius, display: c.display
            };
        };

        // Tinggi semua kartu widget (apakah seragam?)
        const kartu = [...document.querySelectorAll(".tv-top-widgets-grid > *")].map((e) => ({
            kelas: (e.className || "").toString().slice(0, 34),
            tinggi: Math.round(e.getBoundingClientRect().height),
            atas: Math.round(e.getBoundingClientRect().top)
        }));

        // Jarak antar tombol di banner
        const tombolBanner = [...document.querySelectorAll(".tv-pending-banner button, .tv-pending-banner a")].map((e) => ({
            teks: e.textContent.trim().slice(0, 24),
            kiri: Math.round(e.getBoundingClientRect().left),
            kanan: Math.round(e.getBoundingClientRect().right),
            tinggi: Math.round(e.getBoundingClientRect().height)
        }));

        return {
            gridWidget: ukur(".tv-top-widgets-grid"),
            kartu,
            tombolBanner,
            jarakTombol: tombolBanner.length > 1
                ? Math.round(tombolBanner[1].kiri - tombolBanner[0].kanan) : null,
            jarakGridKeBanner: (() => {
                const g = document.querySelector(".tv-top-widgets-grid");
                const bn = document.querySelector(".tv-pending-banner");
                if (!g || !bn) return null;
                return Math.round(bn.getBoundingClientRect().top - g.getBoundingClientRect().bottom);
            })(),
            // Jarak antar item sidebar
            jarakNav: (() => {
                const n = [...document.querySelectorAll(".tv-nav-link")];
                if (n.length < 2) return null;
                return Math.round(n[1].getBoundingClientRect().top - n[0].getBoundingClientRect().bottom);
            })(),
            // Brand: jarak logo ke badge MITRA
            brand: ukur(".tv-sidebar-brand"),
            tinggiBadge: (() => {
                const e = document.querySelector(".tv-brand-tag");
                return e ? Math.round(e.getBoundingClientRect().height) : null;
            })(),
            // Ukuran ikon (apakah seragam?)
            ikon: (() => {
                const set = new Set();
                document.querySelectorAll(".rs-portal-page svg").forEach((s) => {
                    const r = s.getBoundingClientRect();
                    if (r.width > 0) set.add(Math.round(r.width) + "x" + Math.round(r.height));
                });
                return [...set];
            })(),
            // Berapa banyak ikon FontAwesome yang masih tersisa?
            fontAwesome: document.querySelectorAll("i[class*=fa-]").length
        };
    });

    console.log(JSON.stringify(h, null, 2));
    await p.screenshot({ path: "tmp/dash-ukur.png", fullPage: false });
    await b.close();
})();
