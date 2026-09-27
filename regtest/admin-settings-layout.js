"use strict";
// Fixture-only layout and tab checks; never submit forms or Security PIN.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");
const { startFixtureServer } = require("./admin-redesign-fixture");
const out = path.join(__dirname, "admin-redesign-artifacts");
const chrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const expected = ["profile", "store", "content", "mascot", "webhooks", "apikeys", "authconfig", "security"];
(async () => {
    fs.mkdirSync(out, { recursive: true });
    const fixture = await startFixtureServer({ role: "admin" });
    const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox"] });
    const report = [];
    try {
        const page = await browser.newPage();
        const errors = [];
        page.on("pageerror", e => errors.push(e.message));
        await page.evaluateOnNewDocument(() => {
            sessionStorage.setItem("nexshop-admin-token", "fixture-only");
            sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
            window.confirm = () => false;
            window.prompt = () => null;
        });
        for (const width of [1440, 390]) {
            await page.setViewport({ width, height: width === 390 ? 844 : 1000 });
            await page.goto(fixture.base + "/admin/dashboard.html", { waitUntil: "networkidle2" });
            await page.waitForFunction(() => document.getElementById("adminGateOverlay").classList.contains("is-open"));
            await page.screenshot({ path: path.join(out, `workspace-dashboard-${width}.png`), fullPage: true });
            await page.evaluate(() => document.querySelector('#sidebarNav [data-view="settings"]').click());
            await new Promise(resolve => setTimeout(resolve, 450));
            const state = await page.evaluate(() => {
                const tabs = [...document.querySelectorAll("#settingsTabs [data-settings-tab]")];
                const rail = document.querySelector(".settings-rail").getBoundingClientRect();
                const content = document.querySelector(".settings-content").getBoundingClientRect();
                return { width: innerWidth, overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth), tabs: tabs.map(t => t.dataset.settingsTab), active: tabs.filter(t => t.classList.contains("active")).map(t => t.dataset.settingsTab), rail: { x: rail.x, y: rail.y, width: rail.width, height: rail.height }, content: { x: content.x, y: content.y, width: content.width }, formWidth: document.querySelector('#profileForm').getBoundingClientRect().width, logo: document.querySelector(".admin-sidebar-brand img")?.getAttribute("src"), dashboardOrder: [...document.querySelector("#view-dashboard").children].map(e => e.className?.toString().slice(0, 50)) };
            });
            assert.deepEqual(state.tabs, expected);
            assert.deepEqual(state.active, ["profile"]);
            assert.equal(state.overflow, 0);
            assert.equal(state.logo, "../images/nexshop-logo.webp");
            if (width === 1440) { assert(state.content.x > state.rail.x + state.rail.width, "desktop rail must precede form horizontally"); assert(state.formWidth > state.content.width * .9, "profile form should fill desktop settings column"); }
            else assert(state.content.y >= state.rail.y + state.rail.height - 1, `mobile form must follow categories vertically: ${JSON.stringify(state)}`);
            await page.screenshot({ path: path.join(out, `workspace-settings-${width}.png`), fullPage: true });
            // Content is non-sensitive; Store requires a real Security PIN and must stay gated.
            await page.evaluate(() => document.querySelector('#settingsTabs [data-settings-tab="content"]').click());
            await page.waitForFunction(() => document.getElementById("settingsCurrentTitle").textContent === "FAQ / Syarat / Refund", { timeout: 5000 });
            const selected = await page.evaluate(() => ({ title: document.getElementById("settingsCurrentTitle").textContent, visible: !document.getElementById("settingsTabContent").classList.contains("d-none"), profileHidden: document.getElementById("settingsTabProfile").classList.contains("d-none") }));
            assert.equal(selected.title, "FAQ / Syarat / Refund");
            assert(selected.visible && selected.profileHidden);
            report.push({ width, ...state, selected });
        }
        assert.deepEqual(errors, []);
        assert.deepEqual(fixture.unknown, []);
        assert(fixture.requests.every(r => r.method === "GET"));
        fs.writeFileSync(path.join(out, "settings-layout-report.json"), JSON.stringify({ report, errors, unknown: fixture.unknown, mutations: fixture.requests.filter(r => r.method !== "GET") }, null, 2));
        console.log(JSON.stringify({ viewports: report.map(r => ({ width: r.width, overflow: r.overflow, rail: r.rail, content: r.content, selected: r.selected })), errors, unknown: fixture.unknown, mutations: fixture.requests.filter(r => r.method !== "GET") }, null, 2));
    } finally {
        await browser.close();
        await new Promise(resolve => fixture.server.close(resolve));
    }
})().catch(e => { console.error(e); process.exitCode = 1; });
