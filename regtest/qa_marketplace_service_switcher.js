/* Local browser QA using the live read-only catalogue, no backend changes. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));
const root = path.join(__dirname, "..", "nexshop-frontend");
const out = path.join(__dirname, "..", "tmp", "marketplace-mobile-switch-qa");
fs.mkdirSync(out, { recursive: true });
const mime = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".woff2": "font/woff2" };
const server = http.createServer(async (req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (pathname.startsWith("/api/")) {
        try {
            const upstream = await fetch("https://nexshop.cloud" + req.url);
            console.log("API", req.url, upstream.status);
            res.writeHead(upstream.status, { "Content-Type": upstream.headers.get("content-type") || "application/json" });
            res.end(Buffer.from(await upstream.arrayBuffer()));
        } catch (error) { console.error("API ERROR", error); res.writeHead(502); res.end(String(error)); }
        return;
    }
    const relative = /^\/marketplace(?:\/[^/.]+)?\/?$/.test(pathname) ? "marketplace.html" : pathname.replace(/^\//, "");
    const file = path.resolve(root, relative);
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
    try {
        res.writeHead(200, { "Content-Type": mime[path.extname(file)] || "application/octet-stream" });
        res.end(await fs.promises.readFile(file));
    } catch { res.writeHead(404); res.end(); }
});
(async () => {
    await new Promise(resolve => server.listen(3000, "localhost", resolve));
    const base = `http://localhost:${server.address().port}`;
    const browser = await puppeteer.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", args: ["--no-sandbox"] });
    try {
        for (const [label, width, height, mobile] of [["mobile-390", 390, 844, true], ["desktop-1440", 1440, 900, false]]) {
            const page = await browser.newPage();
            await page.setViewport({ width, height, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
            const failures = [];
            page.on("pageerror", error => failures.push(error.message));
            page.on("console", message => { if (message.type() === "error") console.error("BROWSER", message.text()); });
            await page.goto(base + "/marketplace", { waitUntil: "domcontentloaded", timeout: 45000 });
            await page.waitForFunction(() => document.querySelectorAll("#catFilterWrap .cat-btn").length > 2, { timeout: 45000 }).catch(async error => {
                console.error("LOAD STATE", await page.evaluate(() => ({ title: document.title, errors: document.querySelector("#marketGrid")?.textContent?.slice(0, 250), scripts: performance.getEntriesByType("resource").filter(x => x.responseStatus >= 400).map(x => [x.name, x.responseStatus]) })), failures);
                throw error;
            });
            await page.evaluate(() => {
                const consent = document.querySelector("[data-cookie-choice='essential']");
                if (consent && consent.getBoundingClientRect().height) consent.click();
            });
            if (mobile) {
                await page.waitForFunction(() => document.querySelector("#mktBuyOperators .mkt-choice__name")?.textContent === "AstraPay", { timeout: 45000 });
                await page.evaluate(() => [...document.querySelectorAll("#mktBuyTabs .mkt-buy__tab")].find(button => button.dataset.cat === "Pulsa").click());
                await page.waitForFunction(() => document.querySelector("#mktBuyTabs [aria-selected='true']")?.dataset.cat === "Pulsa" && document.querySelector("#mktBuyOperators .mkt-choice__name")?.textContent === "AXIS", { timeout: 10000 });
                assert.equal(await page.evaluate(() => document.querySelector("#mktBuyOperators .mkt-choice__name")?.textContent), "AXIS", "widget must show Pulsa operators, not stale all-category cards");
            }
            await page.evaluate(() => window.scrollTo({ top: document.querySelector("#mktRail").offsetTop, behavior: "instant" }));
            await page.waitForFunction(() => window.scrollY > 500);
            const state = await page.evaluate(() => ({
                width: innerWidth,
                overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                facets: document.querySelectorAll("#catFilterWrap .cat-btn").length,
                switcher: getComputedStyle(document.querySelector("#mktServiceSwitcher")).display,
                logo: document.querySelector(".mkt-nav img")?.getAttribute("src"),
                railY: Math.round(document.querySelector("#mktRail").getBoundingClientRect().top)
            }));
            assert.equal(state.width, width);
            assert.ok(state.overflow <= 0, `${label}: overflow ${state.overflow}`);
            assert.ok(state.facets > 2);
            if (mobile) {
                assert.notEqual(state.switcher, "none");
                assert.ok(await page.evaluate(() => {
                    const rect = document.querySelector("#mktServiceSwitcher").getBoundingClientRect();
                    return rect.top >= 0 && rect.bottom <= innerHeight;
                }), "switcher reachable while scrolled deep");
                await page.click("#mktServiceSwitcher");
                const dialog = await page.evaluate(() => ({
                    open: document.querySelector("#mktServiceDialog").open,
                    options: document.querySelectorAll("#mktServiceOptions button").length,
                    first: document.querySelector("#mktServiceOptions button")?.textContent,
                    focus: document.activeElement?.closest("#mktServiceDialog") !== null
                }));
                console.log("DIALOG STATE", dialog, await page.evaluate(() => ({ loader: getComputedStyle(document.querySelector("#appLoader")).display, switcherDisabled: document.querySelector("#mktServiceSwitcher").disabled, focus: document.activeElement?.outerHTML?.slice(0, 180) })));
                assert.equal(dialog.open, true);
                assert.equal(dialog.options, state.facets);
                assert.equal(dialog.focus, true);
                await page.screenshot({ path: path.join(out, label + "-switcher.png") });
                await page.keyboard.press("Escape");
                assert.equal(await page.evaluate(() => document.querySelector("#mktServiceDialog").open), false);
                assert.equal(await page.evaluate(() => document.activeElement.id), "mktServiceSwitcher");
                await page.click("#mktServiceSwitcher");
                await page.click("#mktServiceOptions button:nth-child(2)");
                await page.waitForFunction(() => location.pathname.startsWith("/marketplace/"), { timeout: 30000 });
                assert.equal(await page.evaluate(() => document.querySelector("#mktServiceDialog").open), false);
                await page.waitForFunction(() => document.querySelector("#mktServiceSwitcher")?.disabled === false, { timeout: 45000 });
                assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
                await page.click("#mktServiceSwitcher");
                assert.equal(await page.evaluate(() => document.querySelectorAll("#mktServiceOptions [aria-pressed='true']").length), 1);
                await page.keyboard.press("Escape");
                await page.screenshot({ path: path.join(out, label + "-category.png") });
            } else {
                assert.equal(state.switcher, "none");
                await page.screenshot({ path: path.join(out, label + ".png") });
            }
            assert.deepEqual(failures, [], `${label}: uncaught errors`);
            console.log(`PASS ${label}`, JSON.stringify(state));
            await page.close();
        }
        console.log("SCREENSHOTS", out);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => server.close());
