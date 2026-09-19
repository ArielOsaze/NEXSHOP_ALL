/* Palette contract: the marketplace accent must stay the cyan measured from
 * the user's reference image, not drift back to a generic blue.
 *
 * Reference measurements (1333x942, 97% dark pixels):
 *   page  #08121F   panel #121729   raised #191D26
 *   accent #4AC2E9 -> hue 223deg, cyan
 *
 * A "blue" accent (hue ~246deg) is what made the page look unlike the
 * reference, so this test fails if the accent hue leaves the cyan band.
 *
 * Colour reading note: Chrome returns computed colours in their authored
 * notation (here oklch), so parsing strings is unreliable. Every colour is
 * therefore painted into a 1x1 canvas and read back as true sRGB pixels.
 *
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
            const canvas = document.createElement("canvas");
            canvas.width = 1;
            canvas.height = 1;
            const ctx = canvas.getContext("2d", { willReadFrequently: true });

            // Paint the colour and read the real pixel back.
            const pixelOf = value => {
                ctx.clearRect(0, 0, 1, 1);
                ctx.fillStyle = value;
                ctx.fillRect(0, 0, 1, 1);
                const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
                return [r, g, b];
            };
            const hueOf = rgb => {
                const [r, g, b] = rgb.map(v => v / 255);
                const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
                if (d === 0) return null;
                let h;
                if (max === r) h = ((g - b) / d) % 6;
                else if (max === g) h = (b - r) / d + 2;
                else h = (r - g) / d + 4;
                return Math.round((h * 60 + 360) % 360);
            };
            const satOf = rgb => {
                const [r, g, b] = rgb.map(v => v / 255);
                const max = Math.max(r, g, b), min = Math.min(r, g, b);
                return max === 0 ? 0 : (max - min) / max;
            };
            const lumOf = rgb => {
                const chan = rgb.map(v => {
                    const c = v / 255;
                    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
                });
                // Skala 0-255 supaya ambang di bawah bisa dibaca langsung.
                return Math.round((0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2]) * 255);
            };

            const root = getComputedStyle(document.documentElement);
            const accentRaw = root.getPropertyValue("--nx-accent").trim();
            const accentRgb = pixelOf(accentRaw);

            const searchBtn = document.querySelector(".mkt-search-btn");
            const searchBtnRaw = searchBtn ? getComputedStyle(searchBtn).backgroundColor : null;
            const searchBtnRgb = searchBtnRaw ? pixelOf(searchBtnRaw) : null;

            // Yang menandai chip aktif adalah ISI latarnya, bukan warna
            // labelnya. Mengukur label membuat navy/putih bisa lolos sebagai
            // "cyan" hanya karena aritmetika hue pada warna nyaris netral.
            const activeChip = document.querySelector(".cat-btn.active");
            const activeChipRaw = activeChip ? getComputedStyle(activeChip).backgroundColor : null;
            const activeChipRgb = activeChipRaw ? pixelOf(activeChipRaw) : null;

            const pageRaw = getComputedStyle(document.querySelector(".marketplace-page")).backgroundColor;
            const pageRgb = pixelOf(pageRaw);

            const nav = document.querySelector(".mkt-nav");
            const navRaw = nav ? getComputedStyle(nav).backgroundColor : null;

            return {
                theme: document.documentElement.dataset.theme,
                accentRaw,
                accentRgb,
                accentHue: hueOf(accentRgb),
                searchBtnRaw,
                searchBtnRgb,
                searchBtnHue: searchBtnRgb ? hueOf(searchBtnRgb) : null,
                searchBtnSat: searchBtnRgb ? satOf(searchBtnRgb) : null,
                activeChipRaw,
                activeChipRgb,
                activeChipHue: activeChipRgb ? hueOf(activeChipRgb) : null,
                activeChipSat: activeChipRgb ? satOf(activeChipRgb) : null,
                pageRaw,
                pageRgb,
                pageLum: lumOf(pageRgb),
                navRaw,
                bodyBeforeBg: getComputedStyle(document.body, "::before").backgroundColor
            };
        });

        check(data.theme === theme, `${theme}: tema aktif`, data.theme);

        check(
            data.accentHue !== null && data.accentHue >= CYAN_MIN && data.accentHue <= CYAN_MAX,
            `${theme}: aksen di rentang cyan referensi`,
            `hue ${data.accentHue}deg (${CYAN_MIN}-${CYAN_MAX}) rgb(${data.accentRgb}) dari ${data.accentRaw}`
        );

        check(
            data.searchBtnHue !== null && data.searchBtnHue >= CYAN_MIN && data.searchBtnHue <= CYAN_MAX
                && data.searchBtnSat >= 0.25,
            `${theme}: tombol Cari memakai cyan referensi`,
            `hue ${data.searchBtnHue}deg sat ${(data.searchBtnSat * 100).toFixed(0)}% rgb(${data.searchBtnRgb})`
        );

        // Dibandingkan dengan hue aksen yang benar-benar terukur, bukan rentang
        // lebar: panel navy (hue 227) sempat lolos sebagai "cyan" karena
        // kebetulan masuk rentang, padahal jelas bukan aksen.
        const chipHueGap = data.activeChipHue === null || data.accentHue === null
            ? 999
            : Math.min(Math.abs(data.activeChipHue - data.accentHue), 360 - Math.abs(data.activeChipHue - data.accentHue));
        check(
            chipHueGap <= 20 && data.activeChipSat >= 0.35,
            `${theme}: chip kategori aktif diisi cyan referensi`,
            `hue ${data.activeChipHue}deg (selisih ${chipHueGap}deg dari aksen), sat ${(data.activeChipSat * 100).toFixed(0)}% rgb(${data.activeChipRgb})`
        );

        if (theme === "dark") {
            check(data.pageLum < 70, "dark: permukaan gelap seperti referensi", `luminance ${data.pageLum} rgb(${data.pageRgb})`);
            check(
                data.bodyBeforeBg !== "rgba(0, 0, 0, 0)" && data.bodyBeforeBg !== "transparent",
                "dark: cahaya cyan latar aktif",
                data.bodyBeforeBg
            );
        } else {
            check(data.pageLum > 200, "light: kertas terang tetap terang", `luminance ${data.pageLum} rgb(${data.pageRgb})`);
        }

        console.log(`      accent rgb(${data.accentRgb}) hue=${data.accentHue} chip rgb(${data.activeChipRgb}) sat=${(data.activeChipSat*100).toFixed(0)}% page=rgb(${data.pageRgb})`);
        await page.close();
    }

    await browser.close();
    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    process.exitCode = failed ? 1 : 0;
})().catch(error => {
    console.error(error.stack || error);
    process.exit(1);
});
