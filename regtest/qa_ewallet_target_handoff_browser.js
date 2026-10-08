"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const puppeteer = (() => { const k = [path.join(__dirname, "..", "node_modules", "puppeteer-core"), path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core")]; for (const x of k) { try { return require(x); } catch (e) { } } return require("puppeteer-core"); })();

const frontend = path.join(__dirname, "..", "nexshop-frontend");
const chrome = process.env.CHROME_PATH || [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"
].find(fs.existsSync);
if (!chrome) throw new Error("Chrome/Edge required for e-wallet browser regression");
const targetNumber = "081234567890";
const mutations = [];
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
        mutations.push(`${req.method} ${req.url}`);
        res.writeHead(405); return res.end("No mutations in fixture");
    }
    let relative = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname.slice(1));
    if (!relative) relative = "marketplace.html";
    const file = path.resolve(frontend, relative);
    if (!file.startsWith(frontend + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        res.writeHead(404); return res.end("Not found");
    }
    res.writeHead(200, { "Content-Type": mime[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
    fs.createReadStream(file).pipe(res);
});

(async () => {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox"] });
    try {
        for (const signedIn of [false, true]) {
            const page = await browser.newPage();
            await page.setViewport({ width: 390, height: 844 });
            await page.evaluateOnNewDocument(signedInMode => {
                localStorage.setItem("nexshop_cookie_consent", "v1.all");
                if (signedInMode) localStorage.setItem("nexshop-public-token", "fixture-not-real");
            }, signedIn);
            await page.setRequestInterception(true);
            page.on("request", async request => {
                const url = new URL(request.url());
                if (!url.pathname.startsWith("/api/")) return request.continue();
                if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) {
                    mutations.push(`${request.method()} ${url.pathname}`);
                    return request.respond({ status: 405, body: "No mutations in fixture", headers: { "Access-Control-Allow-Origin": "*" } });
                }
                let data = {};
                if (url.pathname === "/api/users/me") {
                    // Async profile lookup must finish AFTER original rAF handoff.
                    await new Promise(resolve => setTimeout(resolve, 450));
                    data = { user: { id: 42, email: "buyer@example.test", fullname: "Fixture Buyer", phone: "081111111111", phone_verified_at: "2026-01-01" } };
                } else if (url.pathname === "/api/topup/catalog/operators") {
                    data = {
                        categories: [{ name: "E-Wallet", count: 1 }], total_operators: 1,
                        items: [{ id: "fixture-wallet", name: "DANA", category: "E-Wallet", product_count: 1 }]
                    };
                } else if (url.pathname === "/api/topup/catalog/group/operator/fixture-wallet/products") {
                    data = { products: [{ id: "fixture-10k", nama: "DANA 10.000", kategori: "E-Wallet", harga_jual: 11000, kode_produk: "DANA10" }] };
                }
                return request.respond({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(data) });
            });
            await page.goto(`http://127.0.0.1:${server.address().port}/marketplace.html`, { waitUntil: "domcontentloaded" });
            await page.waitForSelector('.mkt-choice[data-op="fixture-wallet"]', { visible: true });
            await page.click('.mkt-choice[data-op="fixture-wallet"]');
            await page.waitForSelector('.mkt-denom[data-product="fixture-10k"]', { visible: true });
            await page.click('.mkt-denom[data-product="fixture-10k"]');
            await page.type("#mktBuyTarget", targetNumber);
            assert.equal(await page.$eval("#mktBuyCta", node => node.disabled), false);
            await page.click("#mktBuyCta");
            await page.waitForSelector("#mktCheckoutOverlay.is-visible", { timeout: 10000 });
            await new Promise(resolve => setTimeout(resolve, 650));
            const state = await page.evaluate(() => ({
                entered: document.getElementById("mktBuyTarget").value,
                checkout: document.getElementById("mktCheckoutTarget").value,
                label: document.getElementById("mktCheckoutTargetLabel").textContent,
                visible: document.getElementById("mktCheckoutOverlay").classList.contains("is-visible")
            }));
            if (process.env.EWALLET_SCREENSHOT_DIR) {
                fs.mkdirSync(process.env.EWALLET_SCREENSHOT_DIR, { recursive: true });
                const screenshot = path.join(process.env.EWALLET_SCREENSHOT_DIR, `ewallet-checkout-${signedIn ? "signed-in" : "guest"}.png`);
                await page.screenshot({ path: screenshot });
                console.log(`Screenshot: ${screenshot}`);
            }
            assert.equal(state.checkout, targetNumber, `${signedIn ? "signed-in" : "guest"} target lost between quick-buy and checkout: ${JSON.stringify(state)}`);
            console.log(`PASS ${signedIn ? "signed-in" : "guest"}: quick-buy ${state.entered} preserved in visible ${state.label} checkout field`);
            await page.close();
        }
        assert.deepEqual(mutations, [], "No order/payment/API mutation allowed");
    } finally {
        await browser.close();
        await new Promise(resolve => server.close(resolve));
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
