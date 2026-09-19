/* Overlap audit: does any text actually collide with other content?
 *
 * "Nabrak" is geometric, so this measures geometry, not intent:
 *   1. text-vs-text   — two visible text boxes whose rectangles intersect
 *   2. occlusion      — a text box whose own pixels are covered by an
 *                       unrelated element (checked with elementFromPoint)
 *
 * Runs over the marketplace launcher and a service page at several widths.
 * Usage on VPS: node regtest/_audit_overlap.js
 */
const fs = require("fs");
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(fs.existsSync);

const PAGES = [
    { name: "launcher", url: "https://nexshop.cloud/marketplace" },
    { name: "service", url: "https://nexshop.cloud/marketplace/e-wallet" }
];
const WIDTHS = [1440, 1024, 768, 414, 375, 320];

const collect = () => {
    const rect = element => element.getBoundingClientRect();
    const visible = element => {
        if (!element) return false;
        const style = getComputedStyle(element);
        if (style.display === "none" || style.visibility === "hidden") return false;
        if (parseFloat(style.opacity) < 0.05) return false;
        const box = rect(element);
        return box.width > 1 && box.height > 1;
    };

    // Only elements that hold their own text (no text-holding children).
    const hasOwnText = element => {
        for (const node of element.childNodes) {
            if (node.nodeType === 3 && node.textContent.trim().length > 0) return true;
        }
        return false;
    };
    const textElements = [...document.querySelectorAll("body *")]
        .filter(element => hasOwnText(element) && visible(element))
        .filter(element => !element.closest(".nexshop-cookie-banner, #mktThemeToggle"));

    const label = element => {
        const text = (element.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40);
        const cls = typeof element.className === "string" ? element.className.split(/\s+/).filter(Boolean).slice(0, 2).join(".") : "";
        return `${element.tagName.toLowerCase()}${cls ? "." + cls : ""} "${text}"`;
    };

    // 1. text-vs-text collisions. A parent/child pair is normal nesting, not a
    //    collision, so only unrelated boxes are reported.
    const overlaps = [];
    const boxes = textElements.map(element => ({ element, box: rect(element) }));
    for (let i = 0; i < boxes.length; i += 1) {
        for (let j = i + 1; j < boxes.length; j += 1) {
            const a = boxes[i], b = boxes[j];
            if (a.element.contains(b.element) || b.element.contains(a.element)) continue;
            const overlapX = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
            const overlapY = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
            // Sub-3px touching is rounding, not a collision.
            if (overlapX > 3 && overlapY > 3) {
                overlaps.push(`${label(a.element)} X ${label(b.element)} (${Math.round(overlapX)}x${Math.round(overlapY)}px)`);
            }
        }
    }

    // 2. Occlusion: sample points inside each text box; if the hit element is
    //    unrelated and paints something, the text is covered.
    const occlusions = [];
    for (const element of textElements) {
        const box = rect(element);
        if (box.bottom < 0 || box.top > innerHeight) continue;
        const hits = new Set();
        for (const fx of [0.15, 0.5, 0.85]) {
            for (const fy of [0.3, 0.7]) {
                const x = box.left + box.width * fx;
                const y = box.top + box.height * fy;
                if (x < 0 || y < 0 || x > innerWidth - 1 || y > innerHeight - 1) continue;
                const hit = document.elementFromPoint(x, y);
                if (!hit) continue;
                if (hit === element || element.contains(hit) || hit.contains(element)) continue;
                hits.add(hit);
            }
        }
        for (const hit of hits) {
            const style = getComputedStyle(hit);
            const bg = style.backgroundColor;
            const paints = (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") || hit.tagName === "IMG";
            const overlay = style.position === "fixed" || style.position === "absolute";
            if (paints || overlay) {
                occlusions.push(`${label(element)} <- ${label(hit)} [bg=${bg} pos=${style.position}]`);
                break;
            }
        }
    }

    return { overlaps, occlusions, textCount: textElements.length };
};

(async () => {
    if (!chrome) throw new Error("Chrome/Chromium tidak ditemukan di VPS");
    const browser = await puppeteer.launch({ headless: true, executablePath: chrome, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    let problems = 0;
    for (const spec of PAGES) {
        for (const width of WIDTHS) {
            const page = await browser.newPage();
            await page.setViewport({ width, height: width < 900 ? 900 : 1000, isMobile: width < 900, hasTouch: width < 900 });
            try {
                await page.goto(spec.url, { waitUntil: "domcontentloaded", timeout: 90000 });
                await page.waitForSelector(".cat-btn", { timeout: 30000 });
                const consent = await page.$("[data-cookie-choice='essential']");
                if (consent) {
                    const shown = await consent.evaluate(element => {
                        const box = element.getBoundingClientRect();
                        return box.width > 0 && box.height > 0;
                    });
                    if (shown) await consent.click();
                }
                await new Promise(resolve => setTimeout(resolve, 1200));
                const result = await page.evaluate(collect);
                const bad = result.overlaps.length + result.occlusions.length;
                problems += bad;
                console.log(`\n${bad === 0 ? "OK  " : "HIT "} ${spec.name} @${width}  (teks diperiksa: ${result.textCount})`);
                for (const item of result.overlaps.slice(0, 8)) console.log(`      TABRAKAN TEKS: ${item}`);
                for (const item of result.occlusions.slice(0, 8)) console.log(`      TERTUTUP:      ${item}`);
            } catch (error) {
                console.log(`\nERR  ${spec.name} @${width} — ${error.message}`);
                problems += 1;
            }
            await page.close();
        }
    }
    await browser.close();
    console.log(`\nTOTAL MASALAH: ${problems}`);
})().catch(error => { console.error(error.stack || error); process.exit(1); });
