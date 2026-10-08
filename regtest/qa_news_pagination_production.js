/* Production regression contract: pagination must work under NexShop CSP.
 * Usage on VPS: node regtest/qa_news_pagination_production.js
 * It causes only GET requests and does not mutate articles or user data. */
const fs = require("fs");
const path = require("path");
const puppeteer = (() => { const k = [path.join(__dirname, "..", "node_modules", "puppeteer-core"), path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core")]; for (const x of k) { try { return require(x); } catch (e) { } } return require("puppeteer-core"); })();

const chrome = [
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser"
].find(fs.existsSync);
const BASE_URL = "https://nexshop.cloud/berita";
let passed = 0;
let failed = 0;

function check(condition, label, detail = "") {
    console.log(`${condition ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
    if (condition) passed += 1;
    else failed += 1;
}

(async () => {
    if (!chrome) throw new Error("Chrome/Chromium tidak ditemukan di VPS");
    const browser = await puppeteer.launch({
        headless: true,
        executablePath: chrome,
        args: ["--no-sandbox", "--disable-dev-shm-usage"]
    });
    const page = await browser.newPage();
    const apiRequests = [];
    const cspInlineHandlerErrors = [];
    page.on("response", response => {
        if (response.url().includes("/api/news/articles")) apiRequests.push(response.url());
    });
    page.on("console", message => {
        const text = message.text();
        if (text.includes("Executing inline event handler violates")) cspInlineHandlerErrors.push(text);
    });

    try {
        await page.goto(BASE_URL, { waitUntil: "networkidle2", timeout: 90000 });
        // Tutup consent lewat UI aplikasi; ini bukan bypass, karena banner yang
        // belum dipilih memang dapat menutup tombol pagination di perangkat baru.
        const consent = await page.$("[data-cookie-choice='essential']");
        if (consent) await consent.click();
        await page.waitForSelector(".page-btn[aria-label='Halaman berikutnya']", { timeout: 30000 });

        const before = await page.evaluate(() => ({
            active: document.querySelector(".page-btn.active")?.textContent.trim(),
            cards: document.querySelectorAll(".article-card").length,
            firstTitle: document.querySelector(".article-card .card-title")?.textContent.trim(),
            inlineHandlers: [...document.querySelectorAll("#paginationWrap button")]
                .filter(button => button.hasAttribute("onclick")).length,
            nextDisabled: document.querySelector(".page-btn[aria-label='Halaman berikutnya']")?.disabled
        }));
        check(before.active === "1", "halaman awal adalah 1", before.active);
        check(before.cards > 0, "halaman 1 menampilkan artikel", String(before.cards));
        check(before.inlineHandlers === 0, "pagination tidak memakai inline onclick", String(before.inlineHandlers));
        check(before.nextDisabled === false, "tombol halaman berikutnya aktif", String(before.nextDisabled));

        await page.click(".page-btn[aria-label='Halaman berikutnya']");
        await page.waitForFunction(
            () => document.querySelector(".page-btn.active")?.textContent.trim() === "2",
            { timeout: 30000 }
        );
        await page.waitForFunction(() => document.querySelectorAll(".article-card").length > 0, { timeout: 30000 });

        const afterNext = await page.evaluate(() => ({
            active: document.querySelector(".page-btn.active")?.textContent.trim(),
            cards: document.querySelectorAll(".article-card").length,
            firstTitle: document.querySelector(".article-card .card-title")?.textContent.trim(),
            previousDisabled: document.querySelector(".page-btn[aria-label='Halaman sebelumnya']")?.disabled
        }));
        check(afterNext.active === "2", "panah berikutnya pindah ke halaman 2", afterNext.active);
        check(afterNext.cards > 0, "halaman 2 menampilkan artikel", String(afterNext.cards));
        check(afterNext.firstTitle !== before.firstTitle, "isi halaman 2 berbeda dari halaman 1", afterNext.firstTitle);
        check(afterNext.previousDisabled === false, "panah sebelumnya aktif di halaman 2", String(afterNext.previousDisabled));

        await page.click(".page-btn[aria-label='Halaman sebelumnya']");
        await page.waitForFunction(
            title => document.querySelector(".page-btn.active")?.textContent.trim() === "1"
                && document.querySelector(".article-card .card-title")?.textContent.trim() === title,
            { timeout: 30000 },
            before.firstTitle
        );
        const afterPrevious = await page.evaluate(() => ({
            active: document.querySelector(".page-btn.active")?.textContent.trim(),
            cards: document.querySelectorAll(".article-card").length,
            firstTitle: document.querySelector(".article-card .card-title")?.textContent.trim()
        }));
        check(afterPrevious.active === "1", "panah sebelumnya kembali ke halaman 1", afterPrevious.active);
        check(afterPrevious.cards === before.cards, "jumlah artikel halaman 1 dipulihkan", String(afterPrevious.cards));
        check(afterPrevious.firstTitle === before.firstTitle, "isi halaman 1 dipulihkan", afterPrevious.firstTitle);
        check(apiRequests.some(url => /[?&]page=2(?:&|$)/.test(url)), "klik memanggil API halaman 2", apiRequests.join(" | "));
        check(cspInlineHandlerErrors.length === 0, "tidak ada CSP inline-handler error", String(cspInlineHandlerErrors.length));
    } finally {
        await browser.close();
    }

    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    process.exitCode = failed ? 1 : 0;
})().catch(error => {
    console.error(error.stack || error);
    process.exit(1);
});
