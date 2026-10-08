"use strict";

const assert = require("assert");
const fs = require("fs");
const http = require("http");
const path = require("path");
const puppeteer = (() => { const k = [path.join(__dirname, "..", "node_modules", "puppeteer-core"), path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core")]; for (const x of k) { try { return require(x); } catch (e) { } } return require("puppeteer-core"); })();

const root = path.resolve(__dirname, "..");
const frontend = path.join(root, "nexshop-frontend");
const artifactRoot = path.join(__dirname, "artifacts", "topup-redesign");
const phase = process.env.TOPUP_QA_PHASE === "before" ? "before" : "after";
const chromeCandidates = process.platform === "win32"
    ? [
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"
    ]
    : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
const executablePath = process.env.CHROME_PATH || chromeCandidates.find(fs.existsSync);
const mutations = [];

const fixtureProducts = [
    {
        id: "fixture-86",
        kode_produk: "ML86",
        nama: "86 Diamonds + 8 Bonus Diamonds Mobile Legends",
        kategori: "Gaming",
        source_operator_name: "Mobile Legends",
        source_status: "active",
        is_active: true,
        harga_jual: 20000,
        butuh_server_id: true,
        item_icon: null
    },
    {
        id: "fixture-first",
        kode_produk: "MLFTP50",
        nama: "First Top Up 50+Bonus Diamonds",
        kategori: "Gaming",
        source_status: "active",
        is_active: true,
        harga_jual: 15150,
        butuh_server_id: true,
        item_icon: null
    },
    {
        id: "fixture-offline",
        kode_produk: "MLOFF",
        nama: "Weekly Diamond Pass — sedang gangguan",
        kategori: "Gaming",
        source_operator_name: "Mobile Legends",
        source_status: "inactive",
        is_active: false,
        harga_jual: 30000,
        butuh_server_id: true,
        item_icon: null
    }
];

function json(res, payload, status = 200) {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify(payload));
}

function contentType(file) {
    if (file.endsWith(".html")) return "text/html; charset=utf-8";
    if (file.endsWith(".js")) return "application/javascript; charset=utf-8";
    if (file.endsWith(".css")) return "text/css; charset=utf-8";
    if (file.endsWith(".webp")) return "image/webp";
    if (file.endsWith(".png")) return "image/png";
    if (file.endsWith(".ico")) return "image/x-icon";
    if (file.endsWith(".woff2")) return "font/woff2";
    return "application/octet-stream";
}

function fixtureApi(req, res, url) {
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
        mutations.push(`${req.method} ${url.pathname}`);
        return json(res, { message: "Mutation disabled in browser fixture" }, 405);
    }
    if (url.pathname === "/api/users/me") {
        return json(res, { user: null });
    }
    if (url.pathname === "/api/topup/catalog/games") {
        const query = String(url.searchParams.get("q") || "").trim().toLowerCase();
        const matches = query && !"mobile legends diamonds".includes(query) ? [] : [{
            id: "mobile-legends",
            name: "Mobile Legends",
            slug: "mobile-legends",
            category: "Gaming",
            logo: "/images/nexshop-logo.webp",
            product_count: fixtureProducts.length,
            min_price: 20000
        }];
        return json(res, { items: matches, page: 1, limit: 20, total: matches.length, has_more: false });
    }
    if (url.pathname === "/api/topup/catalog/group/game/mobile-legends/products") {
        return json(res, {
            id: "mobile-legends",
            name: "Mobile Legends",
            category: "Gaming",
            logo: "/images/nexshop-logo.webp",
            total: fixtureProducts.length,
            products: fixtureProducts
        });
    }
    if (url.pathname === "/api/topup/catalog/group/game/slug/mobile-legends") {
        return json(res, {
            id: "mobile-legends",
            name: "Mobile Legends",
            category: "Gaming",
            logo: "/images/nexshop-logo.webp",
            product_count: fixtureProducts.length,
            butuh_server_id: true,
            products: fixtureProducts
        });
    }
    if (url.pathname === "/api/products") return json(res, []);
    if (url.pathname === "/api/settings/store") return json(res, { settings: {} });
    return json(res, { items: [], total: 0, page: 1, has_more: false });
}

function createServer() {
    return http.createServer((req, res) => {
        const url = new URL(req.url, "http://127.0.0.1:3000");
        if (url.pathname.startsWith("/api/")) return fixtureApi(req, res, url);
        let relative = decodeURIComponent(url.pathname.replace(/^\//, ""));
        if (!relative || relative === "topup/mobile-legends") relative = "index.html";
        const target = path.resolve(frontend, relative);
        if (!target.startsWith(frontend) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
            res.writeHead(404);
            return res.end("Not found");
        }
        res.writeHead(200, { "Content-Type": contentType(target), "Cache-Control": "no-store" });
        fs.createReadStream(target).pipe(res);
    });
}

async function waitForUi(page) {
    await page.waitForFunction(() => typeof window.openGameDetail === "function", { timeout: 30000 });
    await page.evaluateOnNewDocument(() => localStorage.setItem("nexshop_cookie_consent", "v1.all"));
}

async function openFixture(page) {
    await page.evaluate(products => window.openGameDetail("Mobile Legends", {
        id: "mobile-legends",
        kategori: "Mobile Legends",
        logo: "/images/nexshop-logo.webp",
        products
    }), fixtureProducts);
    await page.waitForSelector("#topupDetail:not(.hidden) .tw-product-card");
    await new Promise(resolve => setTimeout(resolve, 2200));
}

async function collectAcceptance(page) {
    return page.evaluate(() => {
        const steps = [...document.querySelectorAll(".tw-step-dot")].map(node => node.textContent.trim().replace(/\s+/g, " "));
        const active = document.querySelector(".tw-step-dot.active")?.dataset.step;
        const unavailableProduct = document.querySelector('[data-kode="MLOFF"]');
        const searchStatus = document.getElementById("topupSearchMeta");
        return {
            steps,
            active,
            unavailableProductDisabled: Boolean(unavailableProduct?.disabled),
            unavailableProductCopy: unavailableProduct?.textContent || "",
            searchStatusLive: searchStatus?.getAttribute("role") === "status" && searchStatus?.getAttribute("aria-live") === "polite"
        };
    });
}

async function runFlow(page) {
    // Wait for the wizard's smooth scroll after real pointer interactions.
    const pointerClick = page.click.bind(page);
    page.click = async (...args) => { await page.$eval(args[0], node => node.scrollIntoView({behavior:'instant',block:'center'})); await new Promise(resolve => setTimeout(resolve, 400)); await pointerClick(...args); await new Promise(resolve => setTimeout(resolve, 650)); };
    const failures = [];
    const check = (condition, message) => { if (!condition) failures.push(message); };

    const initial = await collectAcceptance(page);
    check(initial.steps.length === 3, `Expected 3 stages, got ${JSON.stringify(initial.steps)}`);
    check(initial.steps.join(" ").match(/Akun.*Nominal.*Pembayaran.*Review/i), `Stage order is unclear: ${initial.steps.join(" | ")}`);
    check(await page.$eval('#twUserId', node => node.getBoundingClientRect().height > 0), 'User ID is hidden until after product selection');
    check(await page.$eval('#twServerWrap', node => !node.classList.contains('hidden')), 'ML Zone ID is hidden before selection despite supplier SKU metadata');
    check(initial.unavailableProductDisabled, "Unavailable product remains selectable");
    check(/tidak tersedia|gangguan/i.test(initial.unavailableProductCopy), "Unavailable product has no actionable status copy");
    check(initial.searchStatusLive, "Catalog search result count is not an announced status");
    const firstTopUp = await page.evaluate(() => ({
        separate: !!document.querySelector('.tw-product-group--first [data-kode="MLFTP50"]'),
        regular: !!document.querySelector('.tw-product-group--regular [data-kode="ML86"]'),
        explanation: document.querySelector('.tw-first-topup-note')?.textContent || ''
    }));
    check(firstTopUp.separate && firstTopUp.regular, 'First Top Up mixed into regular diamonds');
    check(/belum pernah|sekali/i.test(firstTopUp.explanation), 'First Top Up eligibility is unexplained');
    const tileLayout = await page.$eval('[data-kode="ML86"]', card => ({
        width: card.getBoundingClientRect().width,
        height: card.getBoundingClientRect().height,
        labelHeight: card.querySelector('h5').getBoundingClientRect().height,
        gridColumns: getComputedStyle(card.parentElement).gridTemplateColumns.split(' ').length,
        overflows: card.scrollWidth > card.clientWidth + 1
    }));
    check(tileLayout.gridColumns === 2 && tileLayout.height < tileLayout.width && !tileLayout.overflows && tileLayout.labelHeight > 0,
        `Mobile diamond tile is elongated or clipped: ${JSON.stringify(tileLayout)}`);

    await page.click('[data-kode="ML86"]');
    check(await page.$eval('#twServerWrap', node => !node.classList.contains('hidden')), 'Server ID did not appear for selected ML product');
    const selected = await page.$eval('[data-kode="ML86"]', node => ({
        pressed: node.getAttribute("aria-pressed"),
        fullNameVisible: getComputedStyle(node.querySelector("h5")).webkitLineClamp === "none"
    }));
    check(selected.pressed === "true", "Selected nominal does not expose aria-pressed=true");
    check(selected.fullNameVisible, "Mobile nominal label is still line-clamped");

    await page.click("#twNextBtn");
    const invalid = await page.evaluate(() => ({
        step: document.querySelector(".tw-step-dot.active")?.dataset.step,
        error: document.getElementById("twStep1Error")?.textContent || document.querySelector('[role="alert"]')?.textContent || "",
        invalid: document.getElementById("twUserId")?.getAttribute("aria-invalid"),
        focused: document.activeElement?.id
    }));
    check(invalid.step === "1", "Invalid destination advanced to payment");
    check(/user id/i.test(invalid.error), `Destination error is not actionable: ${invalid.error}`);
    check(invalid.invalid === "true" && invalid.focused === "twUserId", "Invalid destination is not focused and identified");

    await page.type("#twUserId", "123456789");
    await page.type("#twServerId", "1234");
    await page.type("#twEmail", "buyer@example.test");
    await page.type("#twPhone", "081234567890");
    await page.click("#twNextBtn");
    check((await page.$eval(".tw-step-dot.active", node => node.dataset.step)) === "2", "Valid destination did not advance to payment");

    await page.click('[data-payment-method="qris"]');
    await page.click("#twPrevBtn");
    const preserved = await page.evaluate(() => ({
        step: document.querySelector(".tw-step-dot.active")?.dataset.step,
        userId: document.getElementById("twUserId").value,
        serverId: document.getElementById("twServerId").value,
        productPressed: document.querySelector('[data-kode="ML86"]')?.getAttribute("aria-pressed")
    }));
    check(preserved.step === "1" && preserved.userId === "123456789" && preserved.serverId === "1234", "Back did not preserve destination fields");
    check(preserved.productPressed === "true", "Back did not preserve nominal selection");

    await page.click("#twNextBtn");
    const paymentPreserved = await page.$eval('[data-payment-method="qris"]', node => node.getAttribute("aria-pressed"));
    check(paymentPreserved === "true", "Back/forward did not preserve payment selection");

    await page.evaluate(() => {
        const qris = PAYMENT_METHODS.find(method => method.id === "qris");
        qris.available = false;
        renderTopupPaymentGrid();
    });
    await page.click("#twNextBtn");
    const unavailablePayment = await page.evaluate(() => ({
        step: document.querySelector(".tw-step-dot.active")?.dataset.step,
        error: document.getElementById("twPaymentError")?.textContent || ""
    }));
    check(unavailablePayment.step === "2", "Unavailable payment advanced to review");
    check(/tidak tersedia/i.test(unavailablePayment.error), `Unavailable payment lacks recovery copy: ${unavailablePayment.error}`);

    await page.evaluate(() => {
        const qris = PAYMENT_METHODS.find(method => method.id === "qris");
        qris.available = true;
        renderTopupPaymentGrid();
    });
    await page.click('[data-payment-method="qris"]');
    await page.click("#twNextBtn");
    const review = await page.evaluate(() => ({
        step: document.querySelector(".tw-step-dot.active")?.dataset.step,
        summary: document.getElementById("twSummary").innerText,
        total: [...document.querySelectorAll("#twSummary .tw-summary-row")].find(row => /Total Bayar/i.test(row.textContent))?.querySelector("strong")?.textContent
    }));
    check(review.step === "3", "Payment did not advance to review");
    check(review.total === "Rp20.000", `Review total is incorrect: ${review.total}`);
    check(/123456789 \(1234\)/.test(review.summary), "Review does not show the retained destination");
    check(mutations.length === 0, `Fixture received forbidden mutation(s): ${mutations.join(", ")}`);
    return failures;
}

if (!executablePath) {
    console.log("SKIP qa_topup_buyer_flow_browser: Chrome/Chromium tidak ditemukan.");
    process.exit(0);
}

(async () => {
    fs.mkdirSync(artifactRoot, { recursive: true });
    const server = createServer();
    await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(3000, "127.0.0.1", resolve);
    });
    const browser = await puppeteer.launch({ executablePath, headless: true, args: ["--no-sandbox"] });
    try {
        const page = await browser.newPage();
        const runtimeErrors = [];
        page.on("pageerror", error => runtimeErrors.push(error.message));
        await page.setRequestInterception(true);
        page.on("request", request => {
            const url = new URL(request.url());
            if (url.hostname === "127.0.0.1") return request.continue();
            return request.abort();
        });
        await page.evaluateOnNewDocument(() => localStorage.setItem("nexshop_cookie_consent", "v1.all"));
        await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
        await page.goto("http://127.0.0.1:3000/index.html", { waitUntil: "domcontentloaded" });
        await waitForUi(page);
        await openFixture(page);
        await page.screenshot({ path: path.join(artifactRoot, `${phase}-mobile.png`), fullPage: true });
        const failures = await runFlow(page);
        await page.screenshot({ path: path.join(artifactRoot, `${phase}-mobile-review.png`), fullPage: true });

        const desktop = await browser.newPage();
        await desktop.setRequestInterception(true);
        desktop.on("request", request => new URL(request.url()).hostname === "127.0.0.1" ? request.continue() : request.abort());
        await desktop.evaluateOnNewDocument(() => localStorage.setItem("nexshop_cookie_consent", "v1.all"));
        await desktop.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });
        await desktop.goto("http://127.0.0.1:3000/index.html", { waitUntil: "domcontentloaded" });
        await waitForUi(desktop);
        await openFixture(desktop);
        await desktop.screenshot({ path: path.join(artifactRoot, `${phase}-desktop.png`), fullPage: true });
        await desktop.close();

        assert.deepStrictEqual(runtimeErrors, [], `Runtime errors: ${runtimeErrors.join(" | ")}`);
        assert.deepStrictEqual(failures, [], `Top-up acceptance failures:\n- ${failures.join("\n- ")}`);
        console.log(`PASS qa_topup_buyer_flow_browser (${phase}): three stages, account + nominal, retention, validation, availability, total, zero mutations`);
    } finally {
        await browser.close();
        await new Promise(resolve => server.close(resolve));
    }
})().catch(error => {
    console.error(error.stack || error.message);
    process.exitCode = 1;
});
