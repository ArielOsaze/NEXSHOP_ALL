/* Contract: the storefront buy widget must work end to end.
 *
 * WHY IT RENDERS LOCALLY
 *   The widget hands off to the page's own checkout, so this contract needs a
 *   page whose API answers. It serves the real files from nexshop-frontend and
 *   intercepts the API with fixtures that mirror the live response shape
 *   (values captured from /api/topup/catalog/operators). That makes the
 *   contract runnable anywhere, including when the production host is down.
 *
 * WHAT THIS PROVES
 *   1. The numbered workflow actually advances: operator -> nominal -> target.
 *   2. The summary fills with the REAL price the API returned, not a guess.
 *   3. The CTA stays disabled until the three inputs are genuinely present.
 *   4. Clicking the CTA hands off to the EXISTING checkout: the modal opens and
 *      its target field is prefilled with the number the buyer typed, so the
 *      buyer never retypes it.
 *
 * Runs against local files with the API intercepted. Fixtures mirror the live
 * response shape (values captured from /api/topup/catalog/operators).
 *
 * Usage: node regtest/qa_marketplace_storefront_flow.js
 */
const fs = require("fs");
const path = require("path");
const http = require("http");
const puppeteer = (() => { const k = [path.join(__dirname, "..", "node_modules", "puppeteer-core"), path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core")]; for (const x of k) { try { return require(x); } catch (e) { } } return require("puppeteer-core"); })();

const FE = path.join(__dirname, "..", "nexshop-frontend");
const CHROME = [
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    process.env.CHROME_PATH
].filter(Boolean).find(fs.existsSync);

const CATEGORIES = [
    { name: "E-Wallet", count: 14 }, { name: "Gaming", count: 4 }, { name: "Hiburan", count: 34 },
    { name: "Paket Data", count: 14 }, { name: "PLN", count: 1 }, { name: "Pulsa", count: 19 }
];
const OPERATORS = [
    { id: "48", name: "Dana", category: "E-Wallet", logo: "", product_count: 79, min_price: 6209, butuh_server_id: false, cek_tagihan: false },
    { id: "9", name: "Gopay", category: "E-Wallet", logo: "", product_count: 32, min_price: 11600, butuh_server_id: false, cek_tagihan: false }
];
const PRODUCTS = [
    { id: "p1", nama: "10.000", harga_jual: 10250 },
    { id: "p3", nama: "50.000", harga_jual: 49950 }
];

const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2" };

function serve() {
    return new Promise(resolve => {
        const server = http.createServer((req, res) => {
            const url = req.url.split("?")[0];
            let rel = url === "/" ? "marketplace.html" : decodeURIComponent(url).replace(/^\//, "");
            if (!path.extname(rel)) rel = rel.replace(/\/$/, "") + ".html";
            const file = path.join(FE, rel);
            if (!file.startsWith(FE) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
            res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
            fs.createReadStream(file).pipe(res);
        });
        server.listen(0, "127.0.0.1", () => resolve(server));
    });
}

let passed = 0, failed = 0;
const check = (ok, label, detail = "") => {
    console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
    ok ? passed++ : failed++;
};

(async () => {
    if (!CHROME) throw new Error("Chrome tidak ditemukan");
    const server = await serve();
    const port = server.address().port;
    const base = `http://127.0.0.1:${port}`;
    const browser = await puppeteer.launch({ headless: true, executablePath: CHROME, args: ["--no-sandbox"] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 1000 });

    const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS" };
    const json = (req, body) => req.respond({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify(body) });

    await page.setRequestInterception(true);
    page.on("request", req => {
        const u = req.url();
        if (u.includes("/api/topup/catalog/operators")) { json(req, { page: 1, limit: 24, total: 159, items: OPERATORS, categories: CATEGORIES, total_operators: 159 }); return; }
        if (u.includes("/products")) { json(req, { products: PRODUCTS }); return; }
        if (u.includes("/api/")) { json(req, {}); return; }
        if (!u.startsWith(base)) { req.abort(); return; }
        req.continue();
    });

    const errors = [];
    page.on("pageerror", e => errors.push("pageerror: " + e.message));

    await page.goto(base + "/marketplace", { waitUntil: "domcontentloaded", timeout: 60000 });
    await new Promise(r => setTimeout(r, 2500));

    const consent = await page.$("[data-cookie-choice='essential']");
    if (consent) {
        const shown = await consent.evaluate(el => el.getBoundingClientRect().height > 0);
        if (shown) { await consent.click(); await new Promise(r => setTimeout(r, 400)); }
    }

    console.log("=== 1. URUTAN LANGKAH ===");
    const steps = await page.$$eval(".mkt-step__num", ns => ns.map(n => n.textContent.trim()));
    check(steps.length === 3 && steps.join(",") === "1,2,3", "tiga langkah bernomor urut", JSON.stringify(steps));

    console.log("\n=== 2. CTA TERKUNCI SAAT BELUM LENGKAP ===");
    check(await page.$eval("#mktBuyCta", b => b.disabled), "CTA disabled sebelum ada pilihan");
    check((await page.$eval("#mktBuyCtaNote", e => e.textContent)).includes("operator"), "catatan CTA menjelaskan langkah berikutnya");

    console.log("\n=== 3. PILIH OPERATOR ===");
    await page.click(".mkt-choice");
    await new Promise(r => setTimeout(r, 1200));
    const afterOp = await page.evaluate(() => ({
        pressed: [...document.querySelectorAll(".mkt-choice")].filter(c => c.getAttribute("aria-pressed") === "true").length,
        sumOp: document.querySelector("#mktBuySumOperator").textContent.trim(),
        denoms: document.querySelectorAll(".mkt-denom").length,
        ctaDisabled: document.querySelector("#mktBuyCta").disabled
    }));
    check(afterOp.pressed === 1, "tepat satu operator bertanda terpilih", String(afterOp.pressed));
    check(afterOp.sumOp === "Dana", "ringkasan mengisi nama operator", afterOp.sumOp);
    check(afterOp.denoms === PRODUCTS.length, "nominal termuat dari API", `${afterOp.denoms} dari ${PRODUCTS.length}`);
    check(afterOp.ctaDisabled, "CTA masih terkunci sebelum nominal dipilih");

    console.log("\n=== 4. PILIH NOMINAL — harga harus dari API, bukan tebakan ===");
    await page.click(".mkt-denom");
    await new Promise(r => setTimeout(r, 600));
    const afterDenom = await page.evaluate(() => ({
        pressed: [...document.querySelectorAll(".mkt-denom")].filter(d => d.getAttribute("aria-pressed") === "true").length,
        sumProduct: document.querySelector("#mktBuySumProduct").textContent.trim(),
        sumPrice: document.querySelector("#mktBuySumPrice").textContent.trim(),
        ctaDisabled: document.querySelector("#mktBuyCta").disabled,
        note: document.querySelector("#mktBuyCtaNote").textContent.trim()
    }));
    check(afterDenom.pressed === 1, "tepat satu nominal bertanda terpilih");
    check(afterDenom.sumProduct === "10.000", "ringkasan mengisi nama produk", afterDenom.sumProduct);
    check(afterDenom.sumPrice === "Rp10.250", "ringkasan memakai harga dari API", afterDenom.sumPrice);
    check(afterDenom.ctaDisabled, "CTA masih terkunci sebelum nomor tujuan diisi");

    console.log("\n=== 5. NOMOR TUJUAN ===");
    await page.click("#mktBuyTarget");
    await page.type("#mktBuyTarget", "0812");
    await new Promise(r => setTimeout(r, 300));
    const tooShort = await page.evaluate(() => ({
        invalid: document.querySelector("#mktBuyTargetField").classList.contains("is-invalid"),
        ctaDisabled: document.querySelector("#mktBuyCta").disabled
    }));
    check(tooShort.invalid, "nomor terlalu pendek ditandai tidak sah");
    check(tooShort.ctaDisabled, "CTA tetap terkunci untuk nomor tidak sah");

    await page.evaluate(() => { document.querySelector("#mktBuyTarget").value = ""; });
    await page.type("#mktBuyTarget", "081298765432");
    await new Promise(r => setTimeout(r, 400));
    const valid = await page.evaluate(() => ({
        valid: document.querySelector("#mktBuyTargetField").classList.contains("is-valid"),
        sumTarget: document.querySelector("#mktBuySumTarget").textContent.trim(),
        ctaDisabled: document.querySelector("#mktBuyCta").disabled
    }));
    check(valid.valid, "nomor wajar ditandai sah");
    check(valid.sumTarget === "081298765432", "ringkasan mengisi nomor tujuan", valid.sumTarget);
    check(!valid.ctaDisabled, "CTA terbuka setelah ketiga langkah lengkap");

    console.log("\n=== 6. SERAH TERIMA KE CHECKOUT YANG SUDAH ADA ===");
    await page.click("#mktBuyCta");
    await new Promise(r => setTimeout(r, 1200));
    const handoff = await page.evaluate(() => {
        const overlay = document.getElementById("mktCheckoutOverlay");
        return {
            overlayVisible: overlay ? overlay.classList.contains("is-visible") : false,
            opName: document.getElementById("mktCheckoutOpName")?.textContent.trim(),
            title: document.getElementById("mktCheckoutTitle")?.textContent.trim(),
            price: document.getElementById("mktCheckoutPrice")?.textContent.trim(),
            target: document.getElementById("mktCheckoutTarget")?.value
        };
    });
    check(handoff.overlayVisible, "modal checkout yang ada terbuka");
    check(handoff.opName === "Dana", "checkout menerima operator", String(handoff.opName));
    check(handoff.title === "10.000", "checkout menerima produk", String(handoff.title));
    check(handoff.price === "Rp10.250", "checkout menerima harga dari API", String(handoff.price));
    check(handoff.target === "081298765432", "nomor tujuan terbawa, pembeli tidak mengetik ulang", String(handoff.target));

    console.log("\n=== 7. TIDAK ADA ERROR JS ===");
    check(errors.length === 0, "tidak ada pageerror", errors.slice(0, 3).join(" | "));

    await browser.close();
    server.close();
    console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
    process.exitCode = failed ? 1 : 0;
})().catch(e => { console.error(e.stack || e); process.exit(1); });
