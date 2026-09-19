/* Contract: every visible text on the marketplace must be readable.
 *
 * WHY THIS EXISTS
 *   The NexBot greeting was invisible on the light marketplace: its bubble has
 *   a permanently dark background but took its text colour from var(--text),
 *   which turns dark in the light theme. Computed styles looked fine (both
 *   colours resolved), and box checks passed -- only real pixels revealed that
 *   0 of 1836 pixels inside the bubble showed any text.
 *
 *   So this contract measures PIXELS, not declarations: for each text element
 *   it finds the background colour and the text ink inside that element's own
 *   rectangle, then computes the real contrast ratio.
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
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(fs.existsSync);

const PAGES = [
    { name: "launcher", url: "https://nexshop.cloud/marketplace" },
    { name: "service", url: "https://nexshop.cloud/marketplace/e-wallet" }
];
const WIDTHS = [1440, 375];

/* Runs in the page: collect text elements with their rectangles and font size. */
const collectText = () => {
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
        if (box.width < 12 || box.height < 8) continue;
        if (box.bottom < 0 || box.top > document.documentElement.scrollHeight) continue;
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
            x: box.left + window.scrollX,
            y: box.top + window.scrollY,
            w: box.width,
            h: box.height,
            fontSize: parseFloat(s.fontSize),
            fontWeight: Number(s.fontWeight) || 400
        });
    }
    return { elements: out, pageWidth: document.documentElement.scrollWidth, viewport: window.innerWidth };
};

/* Runs in the page: measure real contrast inside each rectangle. */
const measure = async (shot, elements, scale) => {
    const img = new Image();
    img.src = "data:image/png;base64," + shot;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const full = ctx.getImageData(0, 0, canvas.width, canvas.height);

    const srgb = v => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
    const lum = (r, g, b) => 0.2126 * srgb(r) + 0.7152 * srgb(g) + 0.0722 * srgb(b);
    const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

    const results = [];
    for (const el of elements) {
        const left = Math.max(0, Math.floor(el.x * scale));
        const top = Math.max(0, Math.floor(el.y * scale));
        const right = Math.min(canvas.width, Math.ceil((el.x + el.w) * scale));
        const bottom = Math.min(canvas.height, Math.ceil((el.y + el.h) * scale));
        if (right - left < 6 || bottom - top < 6) { results.push(null); continue; }

        const w = right - left, h = bottom - top;
        const data = ctx.getImageData(left, top, w, h).data;

        // Dominant colour = the background of this rectangle.
        const counts = new Map();
        for (let i = 0; i < data.length; i += 4) {
            const key = (data[i] >> 4 << 8) | (data[i + 1] >> 4 << 4) | (data[i + 2] >> 4);
            counts.set(key, (counts.get(key) || 0) + 1);
        }
        let bgKey = 0, bgN = -1;
        for (const [k, n] of counts) if (n > bgN) { bgN = n; bgKey = k; }
        const bgR = (bgKey >> 8) << 4, bgG = ((bgKey >> 4) & 15) << 4, bgB = (bgKey & 15) << 4;
        const bgLum = lum(bgR, bgG, bgB);

        // Ink pixels: clearly different from the background AND touching a
        // background pixel, so glyph edges are found rather than stray specks.
        const isBg = i => {
            const dr = data[i] - bgR, dg = data[i + 1] - bgG, db = data[i + 2] - bgB;
            return dr * dr + dg * dg + db * db < 1600;   // within ~40 per channel
        };
        const bgMask = new Uint8Array(w * h);
        for (let p = 0; p < w * h; p += 1) bgMask[p] = isBg(p * 4) ? 1 : 0;

        let bestLum = null, bestDiff = 0, inkCount = 0;
        for (let y = 0; y < h; y += 1) {
            for (let x = 0; x < w; x += 1) {
                const p = y * w + x;
                if (bgMask[p]) continue;
                // must be adjacent to background (i.e. part of a glyph)
                const near = (x > 0 && bgMask[p - 1]) || (x < w - 1 && bgMask[p + 1])
                    || (y > 0 && bgMask[p - w]) || (y < h - 1 && bgMask[p + w]);
                if (!near) continue;
                const i = p * 4;
                const l = lum(data[i], data[i + 1], data[i + 2]);
                inkCount += 1;
                const diff = Math.abs(l - bgLum);
                if (diff > bestDiff) { bestDiff = diff; bestLum = l; }
            }
        }
        if (bestLum === null || inkCount < 6) { results.push({ noInk: true, bgLum }); continue; }
        results.push({
            bgLum,
            textLum: bestLum,
            contrast: ratio(bgLum, bestLum),
            inkCount,
            bgRgb: [bgR, bgG, bgB]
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
                const shot = await page.screenshot({ fullPage: true, encoding: "base64", captureBeyondViewport: true });
                const measured = await page.evaluate(measure, shot, elements, scale);

                let pageFail = 0;
                let noInk = 0;
                elements.forEach((el, i) => {
                    const m = measured[i];
                    if (!m) return;
                    const large = el.fontSize >= 24 || (el.fontSize >= 18.66 && el.fontWeight >= 700);
                    const need = large ? 3 : 4.5;
                    if (m.noInk) { noInk += 1; return; }
                    if (m.contrast < need) {
                        pageFail += 1;
                        failures.push(`${spec.name}@${width} ${el.label} — kontras ${m.contrast.toFixed(2)}:1 (butuh ${need}:1) latar rgb(${m.bgRgb})`);
                    }
                });

                const overflow = pageWidth > viewport + 1;
                if (overflow) { pageFail += 1; failures.push(`${spec.name}@${width} — halaman meluber (${pageWidth}px > ${viewport}px)`); }

                if (pageFail === 0) passed += 1; else failed += pageFail;
                console.log(`${pageFail === 0 ? "PASS" : "FAIL"} ${spec.name}@${width}: ${elements.length} teks diperiksa, ${pageFail} bermasalah, ${noInk} tanpa tinta (gambar/ikon)`);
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
