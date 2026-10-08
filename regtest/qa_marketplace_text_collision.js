/* Contract: no marketplace text may collide with other text.
 *
 * Measured with ink, not boxes.
 *
 * WHY NOT BOXES
 *   Comparing element rectangles produces false alarms:
 *     - an inline box is as tall as its font's ascent+descent, so two adjacent
 *       lines can "intersect" while no glyph touches (measured: the hero kicker
 *       and the heading boxes met at 0px gap but their ink was 12px apart);
 *     - an element hidden by an ANCESTOR's opacity still reports opacity 1 on
 *       itself, so invisible text was reported as "covered";
 *     - a fixed-position floating widget (the NexBot assistant) sits over page
 *       content by design on every page of the site.
 *
 * HOW THIS MEASURES
 *   One full-page screenshot per viewport, then for every text element the ink
 *   bounding box is found inside its own rectangle. Ink = a pixel that differs
 *   from that rectangle's dominant colour, which works for dark-on-light and
 *   light-on-dark alike. Two elements collide only when their INK boxes
 *   intersect, so leading, padding and empty space never produce a hit.
 *
 * Fixed-position overlays are listed separately: they are intentional.
 * Nested elements are skipped: a <span> inside a <p> shares its parent's ink,
 * which is ordinary inline text flow, not a collision.
 *
 * Fails (exit 1) when any ink collision is found.
 * Usage on VPS: node regtest/qa_marketplace_text_collision.js
 */
const fs = require("fs");
const path = require("path");
const puppeteer = (() => { const k = [path.join(__dirname, "..", "node_modules", "puppeteer-core"), path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core")]; for (const x of k) { try { return require(x); } catch (e) { } } return require("puppeteer-core"); })();

const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(fs.existsSync);

const PAGES = [
    { name: "launcher", url: "https://nexshop.cloud/marketplace" },
    { name: "service", url: "https://nexshop.cloud/marketplace/e-wallet" }
];
const WIDTHS = [1440, 1280, 1024, 768, 414, 375, 320];

/* Runs in the page. Returns text elements with their rectangles, plus whether
 * they are inside a fixed-position overlay. */
const collectText = () => {
    const hiddenByAncestor = element => {
            let node = element;
            while (node && node !== document.documentElement) {
                const style = getComputedStyle(node);
                if (style.display === "none" || style.visibility === "hidden") return true;
                if (parseFloat(style.opacity) < 0.08) return true;
                if (node.hasAttribute("hidden") || node.getAttribute("aria-hidden") === "true") return true;
                node = node.parentElement;
            }
            return false;
        };

        /* Terpotong wadah bergulir?
         *
         * Kenapa perlu: elemen di dalam wadah `overflow: auto|hidden|clip` tetap
         * melaporkan kotak penuhnya lewat getBoundingClientRect(), padahal
         * glyph-nya tidak digambar di luar area wadah. Tanpa pemeriksaan ini,
         * tab yang tersembunyi di bar tab bergulir dilaporkan "bertumpuk" dengan
         * teks panel di sebelahnya - padahal di layar tidak ada apa-apa di sana.
         * Terukur: tab "PLN"/"Pulsa" di /marketplace/e-wallet @1024 melaporkan
         * tumpang tindih 14x20px, sementara elementFromPoint() di titik yang sama
         * mengembalikan panel, dan screenshot area itu bersih tanpa teks ganda.
         *
         * Elemen dianggap terpotong hanya kalau kotaknya SELURUHNYA di luar area
         * wadah. Elemen yang sebagian terlihat tetap diperiksa seperti biasa. */
        const clippedAway = element => {
            let node = element.parentElement;
            while (node && node !== document.documentElement) {
                const style = getComputedStyle(node);
                const ox = style.overflowX, oy = style.overflowY;
                const memotong = (v) => v === "auto" || v === "scroll" || v === "hidden" || v === "clip";
                if (memotong(ox) || memotong(oy)) {
                    const box = node.getBoundingClientRect();
                    const r = element.getBoundingClientRect();
                    const luarX = memotong(ox) && (r.right <= box.left + 1 || r.left >= box.right - 1);
                    const luarY = memotong(oy) && (r.bottom <= box.top + 1 || r.top >= box.bottom - 1);
                    if (luarX || luarY) return true;
                }
                node = node.parentElement;
            }
            return false;
        };
    const inFixedOverlay = element => {
        let node = element;
        while (node && node !== document.documentElement) {
            if (getComputedStyle(node).position === "fixed") return true;
            node = node.parentElement;
        }
        return false;
    };
    const hasOwnText = element => {
        for (const node of element.childNodes) {
            if (node.nodeType === 3 && node.textContent.trim().length > 0) return true;
        }
        return false;
    };

    const out = [];
    let index = 0;
    for (const element of document.querySelectorAll("body *")) {
        if (!hasOwnText(element)) continue;
        if (hiddenByAncestor(element)) continue;
        if (clippedAway(element)) continue;
        if (element.closest(".nexshop-cookie-banner")) continue;
        const box = element.getBoundingClientRect();
                if (box.width < 2 || box.height < 2) continue;

                /* Kotak yang benar-benar terlihat.
                 *
                 * Kenapa perlu dipotong: getBoundingClientRect() melaporkan kotak
                 * penuh walau sebagian elemen tersembunyi di dalam wadah bergulir.
                 * Kotak penuh itu membuat tab yang separuh tersembunyi dilaporkan
                 * bertumpuk dengan teks panel di sebelahnya - padahal bagian yang
                 * terlihat tidak menyentuh teks itu sama sekali.
                 *
                 * Terukur di /marketplace/e-wallet @1024: tab "PLN" dilaporkan
                 * bertumpuk 9x10px dengan label "Tujuan", sementara pada 1280px
                 * tidak ada laporan apa pun tanpa perubahan CSS. Bagian tab yang
                 * benar-benar terlihat berhenti di tepi bar tab, sedangkan kotak
                 * penuhnya menjulur 81px ke area panel.
                 *
                 * Yang dipakai adalah irisan kotak elemen dengan setiap leluhur yang
                 * memotong. Kalau irisannya kosong, elemennya dilewati. */
                let visible = { left: box.left, top: box.top, right: box.right, bottom: box.bottom };
                let p2 = element.parentElement;
                while (p2 && p2 !== document.documentElement) {
                    const st = getComputedStyle(p2);
                    const potongX = ["auto", "scroll", "hidden", "clip"].includes(st.overflowX);
                    const potongY = ["auto", "scroll", "hidden", "clip"].includes(st.overflowY);
                    if (potongX || potongY) {
                        const pb = p2.getBoundingClientRect();
                        if (potongX) {
                            visible.left = Math.max(visible.left, pb.left);
                            visible.right = Math.min(visible.right, pb.right);
                        }
                        if (potongY) {
                            visible.top = Math.max(visible.top, pb.top);
                            visible.bottom = Math.min(visible.bottom, pb.bottom);
                        }
                    }
                    p2 = p2.parentElement;
                }
                if (visible.right - visible.left < 2 || visible.bottom - visible.top < 2) continue;

                const text = (element.textContent || "").trim().replace(/\s+/g, " ").slice(0, 34);
                if (!text) continue;
                const cls = typeof element.className === "string"
                    ? element.className.split(/\s+/).filter(Boolean).slice(0, 2).join(".")
                    : "";
                // Ancestor ids: an inline child (e.g. <span> inside a <p>) shares ink
                // with its parent, and that is normal text flow, not a collision. The
                // id lives on the DOM node so nesting can be checked later by identity.
                const id = index += 1;
                element.dataset.nxAuditId = String(id);
                const ancestors = [];
                let parent = element.parentElement;
                while (parent) {
                    if (parent.dataset.nxAuditId) ancestors.push(Number(parent.dataset.nxAuditId));
                    parent = parent.parentElement;
                }
                out.push({
                    id,
                    ancestors,
                    label: `${element.tagName.toLowerCase()}${cls ? "." + cls : ""} "${text}"`,
                    fixed: inFixedOverlay(element),
                    x: visible.left + window.scrollX,
                    y: visible.top + window.scrollY,
                    w: visible.right - visible.left,
                    h: visible.bottom - visible.top
                });
            }
    return { elements: out, pageHeight: document.documentElement.scrollHeight, pageWidth: document.documentElement.scrollWidth };
};

/* Runs in the page. Reads the screenshot and returns each element's ink box. */
const inkBoxes = async (shot, elements, scale) => {
    const img = new Image();
    img.src = "data:image/png;base64," + shot;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const full = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

    const result = [];
    for (const element of elements) {
        // Clamp to the image; skip anything fully outside it.
        const left = Math.max(0, Math.floor(element.x * scale));
        const top = Math.max(0, Math.floor(element.y * scale));
        const right = Math.min(canvas.width, Math.ceil((element.x + element.w) * scale));
        const bottom = Math.min(canvas.height, Math.ceil((element.y + element.h) * scale));
        if (right - left < 2 || bottom - top < 2) { result.push(null); continue; }

        const width = right - left;
        const height = bottom - top;
        const pixels = ctx.getImageData(left, top, width, height).data;

        // Dominant colour = background of this rectangle.
        const counts = new Map();
        for (let i = 0; i < pixels.length; i += 4) {
            const key = (pixels[i] >> 4 << 8) | (pixels[i + 1] >> 4 << 4) | (pixels[i + 2] >> 4);
            counts.set(key, (counts.get(key) || 0) + 1);
        }
        let bestKey = 0, bestCount = -1;
        for (const [key, count] of counts) if (count > bestCount) { bestCount = count; bestKey = key; }
        const bgR = (bestKey >> 8) << 4, bgG = ((bestKey >> 4) & 15) << 4, bgB = (bestKey & 15) << 4;

        // Ink = clearly different from that background.
        let minX = width, minY = height, maxX = -1, maxY = -1, inkCount = 0;
        for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) {
                const i = (y * width + x) * 4;
                const dr = pixels[i] - bgR, dg = pixels[i + 1] - bgG, db = pixels[i + 2] - bgB;
                if (dr * dr + dg * dg + db * db < 3600) continue; // within ~60 per channel
                inkCount += 1;
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
            }
        }
        if (maxX < 0) { result.push(null); continue; }
        result.push({
            // Ink box in CSS pixels.
            left: (left + minX) / scale,
            top: (top + minY) / scale,
            right: (left + maxX + 1) / scale,
            bottom: (top + maxY + 1) / scale,
            inkCount
        });
    }
    return result;
};

(async () => {
    if (!chrome) throw new Error("Chrome/Chromium tidak ditemukan di VPS");
    const browser = await puppeteer.launch({ headless: true, executablePath: chrome, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    let collisions = 0, overlays = 0;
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
                await new Promise(r => setTimeout(r, 1500));

                const { elements, pageHeight } = await page.evaluate(collectText);
                const scale = await page.evaluate(() => window.devicePixelRatio || 1);
                const shot = await page.screenshot({ fullPage: true, encoding: "base64", captureBeyondViewport: true });
                const boxes = await page.evaluate(inkBoxes, shot, elements, scale);

                const pageElements = [], fixedElements = [];
                elements.forEach((element, i) => {
                    const box = boxes[i];
                    if (!box) return;
                    (element.fixed ? fixedElements : pageElements).push({ ...element, ink: box });
                });

                // Pairwise ink intersection. Nested elements are skipped: a
                // <span> inside a <p> legitimately shares its parent's ink.
                const isNested = (a, b) => a.ancestors.includes(b.id) || b.ancestors.includes(a.id);
                const hits = [];
                for (let i = 0; i < pageElements.length; i += 1) {
                    for (let j = i + 1; j < pageElements.length; j += 1) {
                        const a = pageElements[i], b = pageElements[j];
                        if (a.label === b.label) continue;
                        if (isNested(a, b)) continue;
                        const ox = Math.min(a.ink.right, b.ink.right) - Math.max(a.ink.left, b.ink.left);
                        const oy = Math.min(a.ink.bottom, b.ink.bottom) - Math.max(a.ink.top, b.ink.top);
                        if (ox > 2 && oy > 2) {
                            hits.push(`${a.label} X ${b.label} (tinta bertumpuk ${Math.round(ox)}x${Math.round(oy)}px)`);
                        }
                    }
                }

                collisions += hits.length;
                overlays += fixedElements.length;
                console.log(`\n${hits.length === 0 ? "OK  " : "HIT "} ${spec.name} @${width}  teks=${elements.length} (halaman ${pageHeight}px, tetap=${fixedElements.length})`);
                for (const hit of hits.slice(0, 10)) console.log(`      TABRAKAN: ${hit}`);
                if (fixedElements.length) {
                    console.log(`      catatan: ${fixedElements.length} elemen mengambang (overlay tetap, memang di atas konten): ${fixedElements.slice(0, 3).map(e => e.label).join(" | ")}`);
                }
            } catch (error) {
                console.log(`\nERR  ${spec.name} @${width} — ${error.message}`);
                collisions += 1;
            }
            await page.close();
        }
    }
    await browser.close();
    console.log(`\nTOTAL TABRAKAN TINTA: ${collisions}  (elemen mengambang: ${overlays}, bukan cacat)`);
    console.log(`RESULT: ${collisions === 0 ? "PASS" : "FAIL"} — ${collisions} tabrakan`);
    process.exitCode = collisions === 0 ? 0 : 1;
})().catch(error => { console.error(error.stack || error); process.exit(1); });
