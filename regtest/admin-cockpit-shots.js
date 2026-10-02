"use strict";
// Ambil screenshot kondisi terkini untuk evaluasi visual (terang + gelap,
// desktop + tablet + mobile). Read-only terhadap produksi.
const fs = require("fs");
const path = require("path");
const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");
const { startFixtureServer } = require("./admin-redesign-fixture");
const out = path.join(__dirname, "admin-redesign-artifacts", "cockpit");

(async () => {
    fs.mkdirSync(out, { recursive: true });
    const f = await startFixtureServer({ role: "admin" });
    const browser = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: true, args: ["--no-sandbox", "--force-color-profile=srgb"]
    });
    try {
        const p = await browser.newPage();
        const errors = [];
        p.on("pageerror", e => errors.push(e.message));
        await p.evaluateOnNewDocument(() => {
            sessionStorage.setItem("nexshop-admin-token", "fixture-only");
            sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
        });

        for (const theme of ["light", "dark"]) {
            for (const width of [1440, 768, 390]) {
                // Mobile & tablet diemulasi sebagai perangkat SENTUH. Tanpa ini
                // media query (hover: none) tidak aktif dan screenshot
                // menampilkan badge pintasan "Ctrl + K" yang di ponsel
                // sungguhan tidak ada — bukti visual yang menyesatkan.
                const touch = width <= 991;
                await p.setViewport({
                    width,
                    height: width === 390 ? 844 : 1000,
                    deviceScaleFactor: 1,
                    isMobile: touch,
                    hasTouch: touch,
                });
                await p.goto(f.base + "/admin/dashboard.html", { waitUntil: "networkidle2" });
                // `.is-open` di gerbang berarti dashboard SUDAH terbuka.
                // Tunggu kelas itu MUNCUL — itu tanda boot + PIN selesai.
                await p.waitForFunction(() => document.querySelector("#adminGateOverlay")?.classList.contains("is-open"), { timeout: 20000 });
                await p.evaluate(t => {
                    document.documentElement.dataset.theme = t;
                    document.documentElement.setAttribute("data-bs-theme", t);
                    localStorage.setItem("nexshop-admin-theme", t);
                }, theme);
                await new Promise(r => setTimeout(r, 700));
                const state = await p.evaluate(() => ({
                    overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
                    theme: document.documentElement.dataset.theme,
                }));
                await p.screenshot({ path: path.join(out, `${theme}-${width}.png`), fullPage: width !== 390 });
                console.log(JSON.stringify({ theme, width, ...state, errors: errors.length }));
            }
        }
        if (errors.length) console.log("RUNTIME ERRORS:", JSON.stringify(errors, null, 2));
    } finally {
        await browser.close();
        await new Promise(r => f.server.close(r));
    }
})().catch(e => { console.error(e); process.exitCode = 1 });
