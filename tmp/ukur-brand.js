/**
 * Ukur area brand sidebar portal reseller dengan tepat.
 *
 * Yang diperiksa:
 *   - apakah "Partner Portal" terpotong (ellipsis / overflow)
 *   - apakah badge tier (SILVER/MITRA) bertabrakan dengan "NexShop"
 *   - jarak antar elemen
 *   - di ponsel DAN desktop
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
        await p.goto("https://nexshop.cloud/portal-reseller", { waitUntil: "networkidle2", timeout: 60000 });
        await p.waitForFunction(() => typeof window.switchConsoleView === "function", { timeout: 25000 });
        await new Promise((r) => setTimeout(r, 2000));
        await p.evaluate(() => {
            prSembunyi("sectionAuth");
            prTampil(document.getElementById("sectionDashboard"), "flex");
            switchConsoleView("view-dashboard");
        });
        await new Promise((r) => setTimeout(r, 2500));

        // Buka sidebar di ponsel supaya bisa diukur
        if (u.w < 1024) {
            await p.evaluate(() => {
                const sb = document.getElementById("tvSidebar");
                if (sb) { sb.classList.add("open"); sb.classList.add("is-open"); }
            });
            await new Promise((r) => setTimeout(r, 800));
        }

        const h = await p.evaluate(() => {
            const ukur = (sel) => {
                const el = document.querySelector(sel);
                if (!el) return null;
                const r = el.getBoundingClientRect();
                const cs = getComputedStyle(el);
                return {
                    teks: (el.textContent || "").trim().slice(0, 30),
                    kiri: Math.round(r.left), kanan: Math.round(r.right),
                    lebar: Math.round(r.width), tinggi: Math.round(r.height),
                    scrollW: el.scrollWidth, clientW: el.clientWidth,
                    terpotong: el.scrollWidth > el.clientWidth + 1,
                    ellipsis: cs.textOverflow === "ellipsis",
                    nowrap: cs.whiteSpace === "nowrap",
                    overflow: cs.overflow,
                    fontSize: cs.fontSize
                };
            };

            const wrap = document.querySelector(".tv-brand-logo-wrap");
            const wr = wrap ? wrap.getBoundingClientRect() : null;
            const teks = document.querySelector(".tv-brand-text");
            const tr = teks ? teks.getBoundingClientRect() : null;
            const judul = document.querySelector(".tv-brand-title");
            const jr = judul ? judul.getBoundingClientRect() : null;
            const badge = document.querySelector(".tv-brand-tag");
            const br = badge ? badge.getBoundingClientRect() : null;

            // apakah badge bertabrakan dengan judul?
            let tabrakan = false, jarak = null;
            if (badge && judul) {
                const anak = Array.from(judul.children).filter((x) => x !== badge);
                if (anak.length) {
                    const ar = anak[anak.length - 1].getBoundingClientRect();
                    jarak = Math.round(br.left - ar.right);
                    tabrakan = jarak < 2;
                }
            }

            return {
                wrap: wr ? { lebar: Math.round(wr.width), kiri: Math.round(wr.left), kanan: Math.round(wr.right), pad: getComputedStyle(wrap).padding } : null,
                teks: tr ? { lebar: Math.round(tr.width), kiri: Math.round(tr.left), kanan: Math.round(tr.right), minW: getComputedStyle(teks).minWidth } : null,
                judul: ukur(".tv-brand-title"),
                judulKotak: jr ? { lebar: Math.round(jr.width), kiri: Math.round(jr.left), kanan: Math.round(jr.right), display: getComputedStyle(judul).display, gap: getComputedStyle(judul).gap, wrap: getComputedStyle(judul).flexWrap } : null,
                badge: ukur(".tv-brand-tag"),
                badgeKotak: br ? { lebar: Math.round(br.width), kiri: Math.round(br.left), kanan: Math.round(br.right), flexShrink: getComputedStyle(badge).flexShrink } : null,
                sub: ukur(".tv-brand-sub"),
                jarakBadge: jarak,
                tabrakan
            };
        });

        console.log(`\n  ══ ${u.n} (${u.w}px) ══`);
        console.log(`   wrap (a): ${JSON.stringify(h.wrap)}`);
        console.log(`   teks    : ${JSON.stringify(h.teks)}`);
        console.log(`   judul   : ${JSON.stringify(h.judulKotak)}`);
        console.log(`     isi   : ${JSON.stringify(h.judul)}`);
        console.log(`   badge   : ${JSON.stringify(h.badgeKotak)}`);
        console.log(`     isi   : ${JSON.stringify(h.badge)}`);
        console.log(`   sub     : ${JSON.stringify(h.sub)}`);
        console.log(`   jarak badge ke "NexShop": ${h.jarakBadge}px ${h.tabrakan ? "  <-- BERTABRAKAN" : ""}`);

        const masalah = [];
        if (h.sub && h.sub.terpotong) masalah.push("'Partner Portal' TERPOTONG");
        if (h.tabrakan) masalah.push("badge bertabrakan dengan judul");
        if (h.badge && h.badge.terpotong) masalah.push("badge terpotong");
        if (h.judul && h.judul.terpotong) masalah.push("judul terpotong");
        console.log(`   ${masalah.length ? "MASALAH: " + masalah.join(", ") : "tidak ada masalah terukur"}`);

        await p.screenshot({ path: `tmp/brand-${u.n}.png` });
        await p.close();
    }
    await b.close();
})();
