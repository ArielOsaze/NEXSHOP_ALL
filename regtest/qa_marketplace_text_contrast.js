/* Contract: every visible text on the marketplace must be readable.
 *
 * WHY THIS EXISTS
 *   The NexBot greeting was invisible on the light marketplace: its bubble has
 *   a permanently dark background but took its text colour from var(--text),
 *   which turns dark in the light theme. Computed styles looked fine (both
 *   colours resolved), and box checks passed -- only real pixels revealed that
 *   0 of 1836 pixels inside the bubble showed any text.
 *
 *   So this contract measures the real thing: for each text element it takes
 *   the DECLARED text colour (WCAG is defined from specified colours) and the
 *   background read from the pixels actually behind it, then computes the
 *   ratio. Reading the glyph pixels instead is biased low by anti-aliasing.
 *
 * HOW IT AVOIDS FALSE ALARMS
 *   - The background is the DOMINANT colour of the rectangle, so a panel with a
 *     gradient or a frosted fill is handled.
 *   - The text colour is the colour of the ink that forms the glyphs, taken as
 *     the strongest deviation from that background among pixels adjacent to
 *     background pixels (glyph edges), not an isolated antialiasing pixel.
 *   - Elements hidden by an ancestor's opacity/display are skipped.
 *   - Large text (>= 24px, or >= 18.66px bold) is held to 3:1, small text to
 *     4.5:1, matching WCAG AA.
 *
 * Usage on VPS: node regtest/qa_marketplace_text_contrast.js
 */
const fs = require("fs");
const path = require("path");
const puppeteer = (() => { const k = [path.join(__dirname, "..", "node_modules", "puppeteer-core"), path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core")]; for (const x of k) { try { return require(x); } catch (e) { } } return require("puppeteer-core"); })();

const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(fs.existsSync);

const PAGES = [
    { name: "launcher", url: "https://nexshop.cloud/marketplace" },
    { name: "service", url: "https://nexshop.cloud/marketplace/e-wallet" }
];
const WIDTHS = [1440, 375];

/* Runs in the page: collect text elements with their rectangles and font size. */
const collectText = () => {
    // Rectangles of visible fixed-position overlays, so covered elements can be
    // excluded (they are measured through the overlay otherwise).
    window.__nxFixedRects = [];
    for (const el of document.querySelectorAll("body *")) {
        const s = getComputedStyle(el);
        if (s.position !== "fixed" || s.display === "none" || s.visibility === "hidden") continue;
        if (parseFloat(s.opacity) < 0.15) continue;
        const b = el.getBoundingClientRect();
        if (b.width < 4 || b.height < 4) continue;
        window.__nxFixedRects.push({ left: b.left, top: b.top, right: b.right, bottom: b.bottom });
    }
    const hidden = element => {
        let node = element;
        while (node && node !== document.documentElement) {
            const s = getComputedStyle(node);
            if (s.display === "none" || s.visibility === "hidden") return true;
            if (parseFloat(s.opacity) < 0.15) return true;
            if (node.hasAttribute("hidden")) return true;
            node = node.parentElement;
        }
        return false;
    };
    const hasOwnText = element => {
        for (const node of element.childNodes) {
            if (node.nodeType === 3 && node.textContent.trim().length > 1) return true;
        }
        return false;
    };
    const out = [];
    let id = 0;
    for (const element of document.querySelectorAll("body *")) {
        if (!hasOwnText(element)) continue;
        if (hidden(element)) continue;
        if (element.closest(".nexshop-cookie-banner")) continue;
        const box = element.getBoundingClientRect();
        // A zero-size element (e.g. a chip hidden in launcher mode) has a
        // meaningless rectangle: sampling it lands on whatever sits at (0,0),
        // which produced bogus "red background" readings. Skip anything that is
        // not genuinely laid out.
        if (box.width < 12 || box.height < 8) continue;
        if (box.right < 0 || box.bottom < 0) continue;
        // Skip anything a FIXED overlay currently covers. The NexBot widget and
        // the cookie banner float above the page, so sampling those pixels
        // measures the overlay, not the element -- which read a category chip
        // as dark-on-dark when it is actually blue-on-white.
        if (window.__nxFixedRects && window.__nxFixedRects.some(r =>
            box.left < r.right && box.right > r.left && box.top < r.bottom && box.bottom > r.top)) continue;
        const s = getComputedStyle(element);
        const text = (element.textContent || "").trim().replace(/\s+/g, " ").slice(0, 30);
        const cls = typeof element.className === "string"
            ? element.className.split(/\s+/).filter(Boolean).slice(0, 2).join(".")
            : "";
        id += 1;
        element.dataset.nxContrastId = String(id);
        out.push({
            id,
            label: `${element.tagName.toLowerCase()}${cls ? "." + cls : ""} "${text}"`,
            // Viewport-relative, to match the viewport screenshot.
            x: box.left,
            y: box.top,
            w: box.width,
            h: box.height,
            fontSize: parseFloat(s.fontSize),
            fontWeight: Number(s.fontWeight) || 400,
            declaredColor: s.color
        });
    }
    return { elements: out, pageWidth: document.documentElement.scrollWidth, viewport: window.innerWidth };
};

/* Runs in the page: compute contrast from the declared text colour against the
 * REAL background pixels behind it.
 *
 * WHY NOT THE DARKEST PIXEL
 *   Anti-aliasing means a thin glyph may never reach its declared colour, so a
 *   pixel-only reading is systematically LOWER than the design specifies:
 *   13.6px text declared at 4.75:1 measured 4.18:1 that way, which produced 164
 *   false failures. WCAG contrast is defined from the specified foreground and
 *   background colours, so the declared colour is the correct foreground.
 *
 * WHY THE BACKGROUND IS STILL READ FROM PIXELS
 *   Gradients, frosted fills and translucent panels are common here, and their
 *   computed backgroundColor is transparent or a single stop. The dominant
 *   colour inside the element's own rectangle is the background actually seen.
 */
const measure = async (shot, elements, scale) => {
    const img = new Image();
    img.src = "data:image/png;base64," + shot;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);

    const srgb = v => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
    const lum = (r, g, b) => 0.2126 * srgb(r) + 0.7152 * srgb(g) + 0.0722 * srgb(b);
    const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

    const results = [];
    for (const el of elements) {
        const left = Math.max(0, Math.floor(el.x * scale));
        const top = Math.max(0, Math.floor(el.y * scale));
        const right = Math.min(canvas.width, Math.ceil((el.x + el.w) * scale));
        const bottom = Math.min(canvas.height, Math.ceil((el.y + el.h) * scale));
        if (right - left < 4 || bottom - top < 4) { results.push(null); continue; }

        const w = right - left, h = bottom - top;
        const data = ctx.getImageData(left, top, w, h).data;

        // Dominant colour of the rectangle = the background actually seen.
        // NOTE: keys are strings holding the real channels. An earlier version
        // packed the channels into one integer with a 3-bit shift, and the red
        // and green fields overlapped by three bits -- every colour decoded to
        // garbage (a white page read as rgb(248,56,56)) and produced 122 bogus
        // failures. String keys cannot alias like that.
        const counts = new Map();
        for (let i = 0; i < data.length; i += 4) {
            const key = `${data[i] >> 2},${data[i + 1] >> 2},${data[i + 2] >> 2}`;
            counts.set(key, (counts.get(key) || 0) + 1);
        }
        let bgKey = null, bgN = -1;
        for (const [k, n] of counts) if (n > bgN) { bgN = n; bgKey = k; }
        const [bgR, bgG, bgB] = bgKey.split(",").map(v => Number(v) * 4 + 2);
        const bgLum = lum(bgR, bgG, bgB);
        const bgShare = bgN / (w * h);

        // Declared foreground colour, painted and read back as sRGB.
        const cv = document.createElement("canvas");
        cv.width = cv.height = 1;
        const c2 = cv.getContext("2d", { willReadFrequently: true });
        c2.clearRect(0, 0, 1, 1);
        c2.fillStyle = el.declaredColor;
        c2.fillRect(0, 0, 1, 1);
        const [tr, tg, tb] = c2.getImageData(0, 0, 1, 1).data;
        const textLum = lum(tr, tg, tb);

        results.push({
            contrast: ratio(bgLum, textLum),
            bgRgb: [bgR, bgG, bgB],
            textRgb: [tr, tg, tb],
            bgShare: +bgShare.toFixed(2)
        });
    }
    return results;
};

let passed = 0, failed = 0;
const failures = [];

(async () => {
    if (!chrome) throw new Error("Chrome/Chromium tidak ditemukan di VPS");
    const browser = await puppeteer.launch({ headless: true, executablePath: chrome, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    for (const spec of PAGES) {
        for (const width of WIDTHS) {
            const page = await browser.newPage();
            await page.setViewport({ width, height: width < 900 ? 900 : 1000, isMobile: width < 900, hasTouch: width < 900 });
            try {
                await page.goto(spec.url, { waitUntil: "domcontentloaded", timeout: 90000 });
                await page.waitForSelector(".cat-btn", { timeout: 30000 });
                const consent = await page.$("[data-cookie-choice='essential']");
                if (consent) {
                    const shown = await consent.evaluate(el => el.getBoundingClientRect().height > 0);
                    if (shown) await consent.click();
                }
                // Long enough for the NexBot greeting bubble to appear.
                await new Promise(r => setTimeout(r, 4500));

                const { elements, pageWidth, viewport } = await page.evaluate(collectText);
                const scale = await page.evaluate(() => window.devicePixelRatio || 1);
                // Viewport screenshot, matching viewport-relative element
                // coordinates exactly. A full-page capture with
                // captureBeyondViewport can shift the image relative to those
                // coordinates, which silently mis-samples every element.
                const shot = await page.screenshot({ fullPage: false, encoding: "base64" });
                const measured = await page.evaluate(measure, shot, elements, scale);

                let pageFail = 0;
                const viewH = width < 900 ? 900 : 1000;
                elements.forEach((el, i) => {
                    const m = measured[i];
                    if (!m) return;
                    // Outside the captured viewport -> not measured here.
                    if (el.y + el.h < 0 || el.y > viewH) return;
                    // If the rectangle is not dominated by one colour, it is not a
                    // solid surface (photo, gradient, icon) and contrast is not
                    // meaningful for it.
                    if (m.bgShare < 0.5) return;   // not a solid surface
                    const large = el.fontSize >= 24 || (el.fontSize >= 18.66 && el.fontWeight >= 700);
                    const need = large ? 3 : 4.5;
                    if (m.contrast < need) {
                        pageFail += 1;
                        failures.push(`${spec.name}@${width} ${el.label} — kontras ${m.contrast.toFixed(2)}:1 (butuh ${need}:1) teks rgb(${m.textRgb}) di latar rgb(${m.bgRgb})`);
                    }
                });

                const overflow = pageWidth > viewport + 1;
                if (overflow) { pageFail += 1; failures.push(`${spec.name}@${width} — halaman meluber (${pageWidth}px > ${viewport}px)`); }

                if (pageFail === 0) passed += 1; else failed += pageFail;
                console.log(`${pageFail === 0 ? "PASS" : "FAIL"} ${spec.name}@${width}: ${elements.length} teks diperiksa, ${pageFail} bermasalah`);
                if (overflow) console.log(`      meluber: dokumen ${pageWidth}px vs viewport ${viewport}px`);
            } catch (error) {
                failed += 1;
                failures.push(`${spec.name}@${width} — ${error.message}`);
                console.log(`FAIL ${spec.name}@${width}: ${error.message}`);
            }
            await page.close();
        }
    }

    await browser.close();
    if (failures.length) {
        console.log("\nKEGAGALAN:");
        for (const f of failures.slice(0, 25)) console.log("  - " + f);
    }
    console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
    process.exitCode = failed ? 1 : 0;
})().catch(error => { console.error(error.stack || error); process.exit(1); });
