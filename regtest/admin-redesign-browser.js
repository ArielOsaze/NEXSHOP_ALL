#!/usr/bin/env node
"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const puppeteer = require("puppeteer-core");
const { startFixtureServer } = require("./admin-redesign-fixture");

const phaseArg = process.argv.indexOf("--phase");
const phase = phaseArg >= 0 ? process.argv[phaseArg + 1] : "check";
const roleArg = process.argv.indexOf("--role");
const role = roleArg >= 0 ? process.argv[roleArg + 1] : "admin";
const ROOT = path.join(__dirname, "..");
const OUT = path.join(__dirname, "admin-redesign-artifacts");
const CHROME = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"
].find(fs.existsSync);

function installBrowserStubs(page) {
    return page.evaluateOnNewDocument(() => {
        class Modal {
            constructor(el) { this.el = el; Modal.instances.set(el, this); }
            show() { this.el.classList.add("show"); this.el.style.display = "block"; this.el.removeAttribute("aria-hidden"); }
            hide() { this.el.classList.remove("show"); this.el.style.display = "none"; this.el.setAttribute("aria-hidden", "true"); this.el.dispatchEvent(new Event("hidden.bs.modal")); }
            static getOrCreateInstance(el) { return Modal.instances.get(el) || new Modal(el); }
            static getInstance(el) { return Modal.instances.get(el) || null; }
        }
        Modal.instances = new Map();
        class Toast { constructor(el) { this.el = el; } show() { this.el.classList.add("show"); } }
        window.bootstrap = { Modal, Toast };
        window.Chart = class { constructor() {} destroy() {} };
        window.Swal = { fire: async () => ({ isConfirmed: false, value: false }) };
        window.confirm = () => false;
        window.prompt = () => null;
    });
}

async function prepare(page, base) {
    await installBrowserStubs(page);
    await page.goto(base, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
        sessionStorage.setItem("nexshop-admin-token", "fixture-token");
        sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
        localStorage.setItem("nexshop-theme", "light");
    });
    await page.goto(`${base}/admin/dashboard.html`, { waitUntil: "networkidle2", timeout: 45000 });
    await page.waitForFunction(() => document.getElementById("adminGateOverlay")?.classList.contains("is-open"), { timeout: 15000 });
    await new Promise((resolve) => setTimeout(resolve, 900));
}

async function main() {
    assert(CHROME, "Installed Chrome not found");
    fs.mkdirSync(OUT, { recursive: true });
    const fixture = await startFixtureServer({ role });
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--disable-setuid-sandbox"] });
    const errors = [];
    try {
        const page = await browser.newPage();
        page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
        page.on("console", (msg) => { if (msg.type() === "error" && !/favicon/i.test(msg.text())) errors.push(`console: ${msg.text()}`); });

        await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });
        await prepare(page, fixture.base);
        await page.screenshot({ path: path.join(OUT, `${phase}-${role}-desktop.png`), fullPage: true });

        const desktop = await page.evaluate(() => ({
            active: document.querySelector(".view-section:not(.d-none)")?.id,
            gateOpen: document.getElementById("adminGateOverlay")?.classList.contains("is-open"),
            logo: document.querySelector(".admin-sidebar-brand img")?.getAttribute("src"),
            bootstrapCss: getComputedStyle(document.querySelector(".btn")).display,
            bodyWidth: document.body.scrollWidth,
            viewportWidth: innerWidth
        }));
        assert.equal(desktop.active, "view-dashboard");
        assert(desktop.gateOpen);
        assert.equal(desktop.logo, "../images/nexshop-logo.webp");
        assert(desktop.bodyWidth <= desktop.viewportWidth + 2, `desktop overflow ${desktop.bodyWidth}/${desktop.viewportWidth}`);
        assert(await page.$('#view-dashboard .dashboard-command'), 'dashboard command center missing');
        assert(await page.$('#view-dashboard .dash-hero'), 'greeting banner missing');
        assert(await page.$('#view-dashboard .dash-stats'), 'statistics row missing');
        assert(await page.$('#view-dashboard .dash-work'), 'work grid missing');
        assert.equal(await page.$$eval('[data-admin-task]', els => els.length), 3, 'task shortcuts preserved');
        assert.equal(await page.$$eval('section[id^="view-"]', els => new Set(els.map(el => el.id)).size), 20, 'all views preserved');
        const heroTop = await page.$eval('#view-dashboard .dash-hero', el => el.getBoundingClientRect().top);
        const statsTop = await page.$eval('#view-dashboard .dash-stats', el => el.getBoundingClientRect().top);
        const workTop = await page.$eval('#view-dashboard .dash-work', el => el.getBoundingClientRect().top);
        assert(heroTop < statsTop && statsTop < workTop, 'banner, statistics, work must render in reading order');
        await page.click('[data-admin-task="orders"]');
        assert.equal(await page.$eval('.view-section:not(.d-none)', el => el.id), 'view-orders', 'order shortcut still switches view');
        await page.click('#sidebarNav [data-view="dashboard"]');
        await page.type('#adminNavSearch', 'reseller');
        assert((await page.$eval('#adminNavSearchStatus', el => el.textContent)).includes('1 menu'), 'nav search remains usable');
        await page.$eval('#adminNavSearch', el => { el.value = ''; el.dispatchEvent(new Event('input')); });

        await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
        await new Promise((resolve) => setTimeout(resolve, 300));
        await page.click("#mobileMenuToggle");
        await page.waitForFunction(() => document.getElementById("sidebar")?.classList.contains("mobile-open") && document.getElementById("sidebar").getBoundingClientRect().left >= -1);
        await page.screenshot({ path: path.join(OUT, `${phase}-${role}-mobile.png`), fullPage: true });
        const mobile = await page.evaluate(() => ({
            drawerOpen: document.getElementById("sidebar")?.classList.contains("mobile-open"),
            backdrop: document.getElementById("mobileBackdrop")?.classList.contains("active"),
            bodyWidth: document.body.scrollWidth,
            viewportWidth: innerWidth
        }));
        assert(mobile.drawerOpen && mobile.backdrop);
        assert(mobile.bodyWidth <= mobile.viewportWidth + 2, `mobile overflow ${mobile.bodyWidth}/${mobile.viewportWidth}`);
        const drawer = await page.$eval('#sidebar', el => { const r=el.getBoundingClientRect(); return {left:r.left,right:r.right,width:r.width,scroll:el.scrollWidth,client:el.clientWidth}; });
        assert(drawer.left >= -1 && drawer.right <= 390, `mobile drawer clipped ${JSON.stringify(drawer)}`);
        await page.click('#sidebarCloseBtn');
        await page.waitForFunction(() => document.getElementById('sidebar').getBoundingClientRect().right <= 1);
        await page.screenshot({ path: path.join(OUT, `${phase}-${role}-mobile-overview.png`), fullPage: false });
        assert.notEqual(await page.$eval('#view-dashboard .dashboard-command', el => getComputedStyle(el).display), 'none');
        for (const width of [320, 375, 414, 768]) {
            await page.setViewport({ width, height: 844, deviceScaleFactor: 1 });
            const state = await page.evaluate(() => ({
                overflow: document.documentElement.scrollWidth - innerWidth,
                offenders: [...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().right > innerWidth + 1 && getComputedStyle(el).display !== 'none').slice(0,8).map(el => ({id:el.id, cls:String(el.className).slice(0,70), right:el.getBoundingClientRect().right})),
                buttons: [...document.querySelectorAll('#view-dashboard .dashboard-quick-actions .btn')].map(el => {
                    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); const rects = []; let node;
                    while ((node = walker.nextNode())) { if (!node.textContent.trim()) continue; const range = document.createRange(); range.selectNodeContents(node); rects.push(...range.getClientRects()); }
                    return { text: el.textContent.trim(), lines: new Set(rects.map(r => Math.round(r.top))).size, fits: el.scrollWidth <= el.clientWidth + 1 };
                })
            }));
            assert(state.overflow <= 1, `dashboard overflow at ${width}: ${JSON.stringify(state)}`);
            assert(state.buttons.every(b => b.lines === 1 && b.fits), `dashboard action labels clipped/wrapped at ${width}: ${JSON.stringify(state.buttons)}`);
        }

        assert.deepEqual(fixture.unknown, [], 'fixture must cover every requested route');
        assert.deepEqual(errors, [], 'browser must not report console or runtime errors');
        assert(fixture.requests.every(request => request.method === 'GET'), 'fixture must not send mutations');
        const result = { phase, role, desktop, mobile, browserErrors: errors, requests: fixture.requests, unknownRoutes: fixture.unknown };
        fs.writeFileSync(path.join(OUT, `${phase}-${role}-runtime.json`), JSON.stringify(result, null, 2));
        console.log(`admin-redesign-browser ${phase}/${role}: passed; ${fixture.requests.length} fixture requests; ${fixture.unknown.length} unknown routes; ${errors.length} browser errors`);
    } finally {
        await browser.close();
        await new Promise((resolve) => fixture.server.close(resolve));
    }
}

main().catch((error) => { console.error(error.stack || error); process.exitCode = 1; });
