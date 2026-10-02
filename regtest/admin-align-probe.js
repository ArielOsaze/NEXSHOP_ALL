"use strict";
// Verifikasi klaim alignment dengan ANGKA, bukan kesan visual.
const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");
const { startFixtureServer } = require("./admin-redesign-fixture");

(async () => {
    const f = await startFixtureServer({ role: "admin" });
    const browser = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: true, args: ["--no-sandbox"]
    });
    try {
        const p = await browser.newPage();
        await p.evaluateOnNewDocument(() => {
            sessionStorage.setItem("nexshop-admin-token", "fixture-only");
            sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
        });
        await p.setViewport({ width: 1440, height: 1000 });
        await p.goto(f.base + "/admin/dashboard.html", { waitUntil: "networkidle2" });
        await p.waitForFunction(() => document.querySelector("#adminGateOverlay")?.classList.contains("is-open"), { timeout: 20000 });
        await new Promise(r => setTimeout(r, 800));

        const m = await p.evaluate(() => {
            const R = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height) }; };
            const sidebar = document.querySelector(".sidebar").getBoundingClientRect();

            // 4 kartu metrik: lebar & font angka
            const cards = [...document.querySelectorAll(".dashboard-metrics-grid > .card")].map(c => {
                const r = c.getBoundingClientRect();
                const num = c.querySelector("h2");
                return {
                    left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width),
                    numText: num?.textContent?.trim(),
                    numSize: num ? getComputedStyle(num).fontSize : null,
                    numWeight: num ? getComputedStyle(num).fontWeight : null,
                    labelH: c.querySelector("small")?.getBoundingClientRect().height,
                };
            });

            // Kartu tugas: apakah teks terpotong?
            const tasks = [...document.querySelectorAll(".admin-task-links button")].map(b => {
                const r = b.getBoundingClientRect();
                const small = b.querySelector("small");
                const sr = small?.getBoundingClientRect();
                return {
                    w: Math.round(r.width),
                    textOverflow: small ? getComputedStyle(small).overflow : null,
                    smallRight: sr ? Math.round(sr.right) : null,
                    btnRight: Math.round(r.right),
                    clipped: sr ? sr.right > r.right : false,
                    scrollW: b.scrollWidth, clientW: b.clientWidth,
                };
            });

            // Tombol aksi cepat: apakah label satu baris?
            const qa = [...document.querySelectorAll(".dashboard-quick-actions .btn")].map(b => {
                const r = b.getBoundingClientRect();
                return {
                    text: b.textContent.trim(),
                    h: Math.round(r.height),
                    w: Math.round(r.width),
                    lineCount: Math.round(r.height / parseFloat(getComputedStyle(b).lineHeight || "16")),
                    wrap: getComputedStyle(b).whiteSpace,
                };
            });

            return {
                sidebar: { left: Math.round(sidebar.left), right: Math.round(sidebar.right), w: Math.round(sidebar.width) },
                edges: {
                    brand: R(".admin-sidebar-brand"),
                    search: R(".admin-nav-search"),
                    firstNav: R("#sidebarNav .nav-link"),
                    logout: R(".sidebar > .btn-danger"),
                    nav: R("#sidebarNav"),
                },
                metricCards: cards,
                metricRow: R(".dashboard-metrics-grid"),
                taskButtons: tasks,
                quickActions: qa,
                overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
            };
        });

        // Analisis
        const e = m.edges;
        const analysis = {
            searchVsNav_left: e.search.left - e.firstNav.left,
            searchVsNav_right: e.search.right - e.firstNav.right,
            logoutVsSearch_left: e.logout.left - e.search.left,
            logoutVsSearch_right: e.logout.right - e.search.right,
            logoutVsNav_right: e.logout.right - e.firstNav.right,
            metricCardWidths: m.metricCards.map(c => c.w),
            metricNumSizes: m.metricCards.map(c => c.numSize),
            metricNumWeights: m.metricCards.map(c => c.numWeight),
            metricCardsClipped: m.metricCards.some(c => c.right > m.metricRow.right + 1),
            taskClipped: m.taskButtons.some(t => t.clipped),
            taskScrollOverflow: m.taskButtons.some(t => t.scrollW > t.clientW + 1),
            quickActionHeights: m.quickActions.map(q => q.h),
            quickActionMultiLine: m.quickActions.filter(q => q.h > 46).map(q => q.text),
            overflow: m.overflow,
        };
        console.log(JSON.stringify({ analysis, detail: m }, null, 2));
    } finally {
        await browser.close();
        await new Promise(r => f.server.close(r));
    }
})().catch(e => { console.error(e); process.exitCode = 1 });
