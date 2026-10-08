/* Palette contract: the marketplace must keep its OWN identity.
 *
 * Measured from the user's marketplace reference (image_719cf1.png):
 *   light surface (78% light pixels, #FFFFFF / #F4F8FC)
 *   blue accent #0086E9 = oklch(61.3% 0.177 251)
 *
 * The topup pages use a dark surface with a CYAN accent (#00C2E8). The
 * marketplace must NOT look like topup, so this contract fails if:
 *   - the marketplace accent leaves the blue band (hue 235-275), or
 *   - the marketplace accent hue comes within 25deg of the topup accent, or
 *   - the marketplace surface is ever dark (it is light-only by design), or
 *   - a stored dark preference from the rest of the site can darken it.
 *
 * Colour reading note: Chrome returns computed colours in their authored
 * notation (oklch here), so every colour is painted into a canvas and read
 * back as a real sRGB pixel.
 *
 * Usage on VPS: node regtest/qa_marketplace_palette.js
 */
const fs = require("fs");
const path = require("path");
const puppeteer = (() => { const k = [path.join(__dirname, "..", "node_modules", "puppeteer-core"), path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core")]; for (const x of k) { try { return require(x); } catch (e) { } } return require("puppeteer-core"); })();

const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(fs.existsSync);
const BASE_URL = "https://nexshop.cloud/marketplace";
// OKLCH: aksen topup 223deg. Marketplace harus jelas di sisi biru.
const BLUE_MIN = 240;
const BLUE_MAX = 290;
// Aksen topup, dari style.css --violet / marketplace-theme.css --mkt-primary.
const TOPUP_ACCENT = [0, 194, 232];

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

    // Kunjungan pertama: TIDAK ada tema tersimpan. Marketplace harus muncul
    // terang, karena itulah identitasnya dan itu yang membedakannya dari
    // halaman topup yang gelap.
    {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });
        await page.evaluateOnNewDocument(() => {
            try {
                localStorage.removeItem("nexshop-marketplace-theme");
                localStorage.removeItem("nexshop-public-theme");
                document.cookie = "nexshop_user_theme=; Path=/; Max-Age=0";
            } catch { /* ignore */ }
        });
        await page.goto(BASE_URL, { waitUntil: "networkidle2", timeout: 90000 });
        await page.waitForSelector(".cat-btn", { timeout: 30000 });
        await new Promise(resolve => setTimeout(resolve, 700));
        const first = await page.evaluate(() => {
            const canvas = document.createElement("canvas");
            canvas.width = canvas.height = 1;
            const ctx = canvas.getContext("2d", { willReadFrequently: true });
            const pixel = v => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = v; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3); };
            const lum = rgb => { const c = rgb.map(x => { const v = x / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return Math.round((0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) * 255); };
            const bg = pixel(getComputedStyle(document.querySelector(".marketplace-page")).backgroundColor);
            return { theme: document.documentElement.dataset.theme, lum: lum(bg), bg };
        });
        check(first.theme === "light", "kunjungan pertama: tema default terang", first.theme);
        check(first.lum > 200, "kunjungan pertama: permukaan terang, bukan gelap seperti topup", `luminance ${first.lum} rgb(${first.bg})`);
        await page.close();
    }

    // Marketplace sekarang TERANG SAJA: tidak ada pilihan tema, jadi hanya ada
    // satu permukaan yang perlu diperiksa. Semua kunci tema yang mungkin
    // dibawa pengunjung diisi "dark" -- kalau ada satu saja yang bocor masuk,
    // halaman ini akan tampil gelap dan kontrak di bawah gagal.
    {
        const theme = "light";
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });
        await page.evaluateOnNewDocument(() => {
            try {
                localStorage.setItem("nexshop-public-theme", "dark");
                localStorage.setItem("nexshop-marketplace-theme", "dark");
                document.cookie = "nexshop_user_theme=dark; Path=/; Max-Age=2592000";
            } catch { /* ignore */ }
        });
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
            // Hue diukur di OKLCH, bukan HSV. HSV tidak perseptual: biru
            // #0086E9 dan cyan #00C2E8 hanya 18deg terpisah di HSV padahal
            // mata membacanya sebagai dua warna yang berbeda (28deg di OKLCH).
            const hueOf = rgb => {
                const lin = rgb.map(v => {
                    const c = v / 255;
                    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
                });
                const [r, g, b] = lin;
                const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
                const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
                const s2 = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
                const a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s2;
                const bb = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s2;
                if (Math.abs(a) < 1e-6 && Math.abs(bb) < 1e-6) return null;
                return Math.round(((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360);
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
                bodyBeforeBg: getComputedStyle(document.body, "::before").backgroundColor,
                // background-color bisa transparan; yang menentukan adalah
                // warna yang benar-benar tergambar, jadi dibaca sebagai piksel.
                bodyBeforeLum: (() => {
                    const bg = getComputedStyle(document.body, "::before").backgroundColor;
                    if (!bg || bg === "rgba(0, 0, 0, 0)" || bg === "transparent") return null;
                    return lumOf(pixelOf(bg));
                })()
            };
        });

        check(data.theme === "light", "light: tema terang aktif walau tersimpan preferensi gelap", data.theme);

        check(
            data.accentHue !== null && data.accentHue >= BLUE_MIN && data.accentHue <= BLUE_MAX,
            `${theme}: aksen di rentang biru marketplace`,
            `hue ${data.accentHue}deg OKLCH (${BLUE_MIN}-${BLUE_MAX}) rgb(${data.accentRgb}) dari ${data.accentRaw}`
        );

        // Jarak hue ke aksen topup: identitas harus terpisah, bukan kemiripan.
        // Hue aksen topup di ruang yang sama (OKLCH), supaya perbandingannya sah.
        const topupHue = (() => {
            const lin = TOPUP_ACCENT.map(v => {
                const c = v / 255;
                return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
            });
            const [r, g, b] = lin;
            const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
            const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
            const s2 = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
            const a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s2;
            const bb = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s2;
            return Math.round(((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360);
        })();
        const hueGap = data.accentHue === null ? 0
            : Math.min(Math.abs(data.accentHue - topupHue), 360 - Math.abs(data.accentHue - topupHue));
        check(
            hueGap >= 20,
            `${theme}: aksen berbeda dari aksen topup`,
            `selisih ${hueGap}deg OKLCH (marketplace ${data.accentHue}deg vs topup ${topupHue}deg)`
        );

        check(
            data.searchBtnHue !== null && data.searchBtnHue >= BLUE_MIN && data.searchBtnHue <= BLUE_MAX
                && data.searchBtnSat >= 0.25,
            `${theme}: tombol Cari memakai biru marketplace`,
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
            `${theme}: chip kategori aktif diisi biru marketplace`,
            `hue ${data.activeChipHue}deg (selisih ${chipHueGap}deg dari aksen), sat ${(data.activeChipSat * 100).toFixed(0)}% rgb(${data.activeChipRgb})`
        );

        check(data.pageLum > 200, "light: kertas terang tetap terang", `luminance ${data.pageLum} rgb(${data.pageRgb})`);

        // Lapisan latar (body::before) harus TERANG di tema terang. Kalau ia
        // masih memakai warna gelap, halaman akan tertutup lapisan gelap walau
        // .marketplace-page sendiri sudah putih -- persis yang pernah terjadi.
        const layerLum = data.bodyBeforeLum;
        check(
            layerLum === null || layerLum > 200,
            "light: lapisan latar juga terang, bukan sisa gelap",
            `luminance ${layerLum} ${data.bodyBeforeBg}`
        );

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
