/* The marketplace must stay light even when the rest of the site is dark.
 * This is the exact scenario that kept it dark for real visitors.
 * Usage on VPS: node regtest/qa_marketplace_theme_isolation.js
 */
const fs = require("fs");
const path = require("path");
const puppeteer = (() => { const k = [path.join(__dirname, "..", "node_modules", "puppeteer-core"), path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core")]; for (const x of k) { try { return require(x); } catch (e) { } } return require("puppeteer-core"); })();

const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(fs.existsSync);
const BASE = "https://nexshop.cloud/marketplace";
let passed = 0, failed = 0;
const check = (ok, label, detail = "") => {
    console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
    ok ? passed++ : failed++;
};

const lumOf = async page => page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const pixel = v => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = v; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const lum = rgb => { const c = rgb.map(x => { const v = x / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return Math.round((0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) * 255); };
    const page_ = document.querySelector(".marketplace-page");
    const bg = pixel(getComputedStyle(page_).backgroundColor);
    return { theme: document.documentElement.dataset.theme, lum: lum(bg), rgb: bg };
});

(async () => {
    if (!chrome) throw new Error("Chrome/Chromium tidak ditemukan di VPS");
    const browser = await puppeteer.launch({ headless: true, executablePath: chrome, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    // 1. Site-wide dark preference must NOT darken the marketplace.
    {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });
        await page.evaluateOnNewDocument(() => {
            document.cookie = "nexshop_user_theme=dark; Path=/; Max-Age=2592000";
            try { localStorage.setItem("nexshop-public-theme", "dark"); } catch { /* ignore */ }
        });
        await page.goto(BASE, { waitUntil: "networkidle2", timeout: 90000 });
        await page.waitForSelector(".cat-btn", { timeout: 30000 });
        await new Promise(r => setTimeout(r, 900));
        const d = await lumOf(page);
        check(d.lum > 200, "situs gelap: marketplace tetap terang", `theme=${d.theme} luminance ${d.lum} rgb(${d.rgb})`);
        await page.close();
    }

    // 2. There is no theme choice at all: nothing can make it dark.
    {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });
        await page.evaluateOnNewDocument(() => {
            // Every key a user might carry, plus the old marketplace key.
            document.cookie = "nexshop_user_theme=dark; Path=/; Max-Age=2592000";
            try {
                localStorage.setItem("nexshop-public-theme", "dark");
                localStorage.setItem("nexshop-marketplace-theme", "dark");
                localStorage.setItem("theme", "dark");
            } catch { /* ignore */ }
        });
        await page.goto(BASE, { waitUntil: "networkidle2", timeout: 90000 });
        await page.waitForSelector(".cat-btn", { timeout: 30000 });
        await new Promise(r => setTimeout(r, 900));
        const d = await lumOf(page);
        check(d.theme === "light" && d.lum > 200, "tanpa pilihan tema: tetap terang walau semua kunci berisi dark",
            `theme=${d.theme} luminance ${d.lum}`);
        const hasToggle = await page.evaluate(() => Boolean(document.querySelector("#mktThemeToggle")));
        check(!hasToggle, "tombol ganti tema sudah tidak ada di halaman", `mktThemeToggle=${hasToggle}`);
        await page.close();
    }

    // 3. The marketplace must not write any site-wide theme key.
    {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });
        await page.goto(BASE, { waitUntil: "networkidle2", timeout: 90000 });
        await page.waitForSelector(".cat-btn", { timeout: 30000 });
        await new Promise(r => setTimeout(r, 900));
        const keys = await page.evaluate(() => ({
            site: (() => { try { return localStorage.getItem("nexshop-public-theme"); } catch { return "blocked"; } })(),
            market: (() => { try { return localStorage.getItem("nexshop-marketplace-theme"); } catch { return "blocked"; } })()
        }));
        check(keys.site === null && keys.market === null,
            "marketplace tidak menyimpan preferensi tema apa pun", `site=${keys.site} market=${keys.market}`);
        await page.close();
    }

    await browser.close();
    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    process.exitCode = failed ? 1 : 0;
})().catch(e => { console.error(e.stack || e); process.exit(1); });
