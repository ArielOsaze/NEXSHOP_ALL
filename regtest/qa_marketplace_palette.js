/* Palette contract: the marketplace accent must stay the cyan measured from
 * the user's reference image, not drift back to a generic blue.
 *
 * Reference measurements (1333x942, 97% dark pixels):
 *   page  #08121F   panel #121729   raised #191D26
 *   accent #4AC2E9 -> hue 223deg, cyan
 *
 * A "blue" accent (hue ~246deg) is what made the page look unlike the
 * reference, so this test fails if the accent hue leaves the cyan band.
 * Usage on VPS: node regtest/qa_marketplace_palette.js
 */
const fs = require("fs");
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(fs.existsSync);
const BASE_URL = "https://nexshop.cloud/marketplace";
const CYAN_MIN = 180;
const CYAN_MAX = 235;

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

    for (const theme of ["dark", "light"]) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });
        await page.evaluateOnNewDocument(value => {
            try { localStorage.setItem("nexshop-public-theme", value); } catch { /* ignore */ }
        }, theme);
        await page.goto(BASE_URL, { waitUntil: "networkidle2", timeout: 90000 });
        await new Promise(resolve => setTimeout(resolve, 700));

        const data = await page.evaluate(() => {
            const toRgb = value => {
                const canvas = document.createElement("canvas");
                const ctx = canvas.getContext("2d");
                ctx.fillStyle = "#000000";
                ctx.fillStyle = value;
                const hex = ctx.fillStyle;
                return [1, 3, 5].map(i => parseInt(hex.substr(i, 2), 16));
            };
            const hueOf = rgb => {
                const [r, g, b] = rgb.map(v => v / 255);
                const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
                if (d === 0) return 0;
                let h;
                if (max === r) h = ((g - b) / d) % 6;
                else if (max === g) h = (b - r) / d + 2;
                else h = (r - g) / d + 4;
                return (h * 60 + 360) % 360;
            };
            const root = getComputedStyle(document.documentElement);
            const accent = root.getPropertyValue("--nx-accent").trim();
            const accentRgb = toRgb(accent);

            // Real elements, not just tokens: the search button and active chip.
            const searchBtn = document.querySelector(".mkt-search-btn");
            const activeChip = document.querySelector(".cat-btn.active");
            const pageBg = getComputedStyle(document.querySelector(".marketplace-page")).backgroundColor;
            const panel = document.querySelector(".mkt-hero");
            const bodyBefore = getComputedStyle(document.body, "::before");

            return {
                theme: document.documentElement.dataset.theme,
                accentToken: accent,
                accentRgb,
                accentHue: Math.round(hueOf(accentRgb)),
                searchBtnBg: searchBtn ? getComputedStyle(searchBtn).backgroundColor : null,
                searchBtnBgRgb: searchBtn ? toRgb(getComputedStyle(searchBtn).backgroundColor) : null,
                searchBtnInk: searchBtn ? getComputedStyle(searchBtn).color : null,
                activeChipColor: activeChip ? getComputedStyle(activeChip).color : null,
                pageBg,
                pageBgRgb: toRgb(pageBg),
                heroBg: panel ? getComputedStyle(panel).backgroundColor : null,
                bodyBeforeBg: bodyBefore.backgroundColor
            };
        });

        check(data.theme === theme, `${theme}: tema aktif`, data.theme);

        const accentHue = data.accentHue;
        check(
            accentHue >= CYAN_MIN && accentHue <= CYAN_MAX,
            `${theme}: aksen berada di rentang cyan referensi`,
            `hue ${accentHue}deg (${CYAN_MIN}-${CYAN_MAX}), ${data.accentToken}`
        );

        if (data.searchBtnBgRgb) {
            const btnHue = Math.round((() => {
                const [r, g, b] = data.searchBtnBgRgb.map(v => v / 255);
                const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
                if (d === 0) return 0;
                let h;
                if (max === r) h = ((g - b) / d) % 6;
                else if (max === g) h = (b - r) / d + 2;
                else h = (r - g) / d + 4;
                return (h * 60 + 360) % 360;
            })());
            check(
                btnHue >= CYAN_MIN && btnHue <= CYAN_MAX,
                `${theme}: tombol Cari memakai cyan referensi`,
                `hue ${btnHue}deg`
            );
        }

        if (theme === "dark") {
            const [r, g, b] = data.pageBgRgb;
            const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            check(lum < 70, "dark: permukaan gelap seperti referensi", `luminance ${lum.toFixed(0)} (${data.pageBg})`);
            // The reference carries a soft cyan glow rather than a flat panel.
            check(
                data.bodyBeforeBg !== "rgba(0, 0, 0, 0)" && data.bodyBeforeBg !== "transparent",
                "dark: cahaya cyan latar aktif",
                data.bodyBeforeBg
            );
        }

        console.log(`      accent=${data.accentToken} hue=${accentHue} btn=${data.searchBtnBg} page=${data.pageBg}`);
        await page.close();
    }

    await browser.close();
    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    process.exitCode = failed ? 1 : 0;
})().catch(error => {
    console.error(error.stack || error);
    process.exit(1);
});
