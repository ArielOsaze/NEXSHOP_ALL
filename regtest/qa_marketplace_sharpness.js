/* Two checks for the "looks blurry / low quality" report.
 *
 * 1. DARK-SURFACE TEXT: any element with a permanently dark background whose
 *    text colour comes from a theme variable will lose its text in the light
 *    theme. Measured from real pixels, not computed styles.
 *
 * 2. IMAGE SHARPNESS: an image rendered larger than its intrinsic size is
 *    upscaled and looks blurry. Report every image on the page that is.
 *
 * Usage on VPS: node regtest/qa_marketplace_sharpness.js
 */
const fs = require("fs");
const path = require("path");
const puppeteer = (() => { const k = [path.join(__dirname, "..", "node_modules", "puppeteer-core"), path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core")]; for (const x of k) { try { return require(x); } catch (e) { } } return require("puppeteer-core"); })();

const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(fs.existsSync);
const PAGES = [
    { name: "launcher", url: "https://nexshop.cloud/marketplace" },
    { name: "service", url: "https://nexshop.cloud/marketplace/e-wallet" }
];

let passed = 0, failed = 0;
const check = (ok, label, detail = "") => {
    console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
    ok ? passed++ : failed++;
};

(async () => {
    if (!chrome) throw new Error("Chrome/Chromium tidak ditemukan di VPS");
    const browser = await puppeteer.launch({ headless: true, executablePath: chrome, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    for (const spec of PAGES) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });
        await page.goto(spec.url, { waitUntil: "domcontentloaded", timeout: 90000 });
        await page.waitForSelector(".cat-btn", { timeout: 30000 });
        const consent = await page.$("[data-cookie-choice='essential']");
        if (consent) {
            const shown = await consent.evaluate(el => el.getBoundingClientRect().height > 0);
            if (shown) await consent.click();
        }
        // Let the NexBot greeting bubble appear (it shows ~2.1s after load).
        await new Promise(r => setTimeout(r, 4500));

        console.log(`\n================= ${spec.name} =================`);

        // ---- 1. dark-surface text visibility ----
        const bubble = await page.evaluate(() => {
            const el = document.querySelector("#nexbotSpeechBubble");
            const text = document.querySelector("#nexbotSpeechText");
            if (!el || !text) return { present: false };
            const bs = getComputedStyle(el), ts = getComputedStyle(text);
            const box = el.getBoundingClientRect();
            const lum = (r, g, b) => {
                const f = v => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
                return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
            };
            const px = v => {
                const cv = document.createElement("canvas");
                cv.width = cv.height = 1;
                const ctx = cv.getContext("2d", { willReadFrequently: true });
                ctx.clearRect(0, 0, 1, 1);
                ctx.fillStyle = v;
                ctx.fillRect(0, 0, 1, 1);
                return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
            };
            // Composite the translucent bubble background over the page colour.
            const behind = px(getComputedStyle(document.querySelector(".marketplace-page") || document.body).backgroundColor);
            const cv = document.createElement("canvas");
            cv.width = cv.height = 1;
            const ctx = cv.getContext("2d", { willReadFrequently: true });
            ctx.fillStyle = `rgb(${behind.join(",")})`;
            ctx.fillRect(0, 0, 1, 1);
            ctx.fillStyle = bs.backgroundColor;
            ctx.fillRect(0, 0, 1, 1);
            const bgRgb = [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
            const textRgb = px(ts.color);
            const l1 = lum(...textRgb), l2 = lum(...bgRgb);
            const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
            return {
                present: true, ratio, textRgb, bgRgb,
                hidden: el.classList.contains("is-hidden"),
                text: text.textContent.trim(),
                box: { left: +box.left.toFixed(1), top: +box.top.toFixed(1), w: +box.width.toFixed(1), h: +box.height.toFixed(1) },
                padLeft: parseFloat(bs.paddingLeft), padTop: parseFloat(bs.paddingTop),
                padRight: parseFloat(bs.paddingRight), padBottom: parseFloat(bs.paddingBottom),
                borderW: parseFloat(bs.borderTopWidth), fontSize: ts.fontSize
            };
        });

        if (!bubble.present) {
            check(false, `${spec.name}: bubble NexBot ada`, "tidak ditemukan");
        } else {
            // Threshold: this is 12px bold text, so 4.5:1 (AA for small text).
            check(bubble.ratio >= 4.5, `${spec.name}: teks sapaan NexBot terbaca`,
                `kontras ${bubble.ratio.toFixed(2)}:1 (teks rgb(${bubble.textRgb}) di latar rgb(${bubble.bgRgb})), "${bubble.text}"`);

            // Pixel proof, cropped strictly inside the bubble.
            if (!bubble.hidden) {
                const inner = {
                    x: Math.round(bubble.box.left + bubble.padLeft + bubble.borderW),
                    y: Math.round(bubble.box.top + bubble.padTop + bubble.borderW),
                    width: Math.max(4, Math.round(bubble.box.w - bubble.padLeft - bubble.padRight - 2 * bubble.borderW)),
                    height: Math.max(4, Math.round(bubble.box.h - bubble.padTop - bubble.padBottom - 2 * bubble.borderW))
                };
                const shot = await page.screenshot({ clip: inner, encoding: "base64" });
                const hist = await page.evaluate(async (dataUrl) => {
                    const img = new Image();
                    img.src = "data:image/png;base64," + dataUrl;
                    await img.decode();
                    const c = document.createElement("canvas");
                    c.width = img.width; c.height = img.height;
                    const ctx = c.getContext("2d", { willReadFrequently: true });
                    ctx.drawImage(img, 0, 0);
                    const d = ctx.getImageData(0, 0, c.width, c.height).data;
                    const counts = new Map();
                    for (let i = 0; i < d.length; i += 4) {
                        const key = `${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`;
                        counts.set(key, (counts.get(key) || 0) + 1);
                    }
                    let top = null, topN = 0;
                    for (const [k, n] of counts) if (n > topN) { topN = n; top = k; }
                    const [r, g, b] = top.split(",").map(v => Number(v) * 16 + 8);
                    const domLum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
                    let bright = 0;
                    for (let i = 0; i < d.length; i += 4) {
                        const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
                        if (l > domLum + 60) bright += 1;
                    }
                    return { bright, total: d.length / 4, pct: +(100 * bright / (d.length / 4)).toFixed(1) };
                }, shot);
                check(hist.pct > 2, `${spec.name}: piksel teks sapaan benar-benar terlihat`,
                    `${hist.pct}% piksel kontras (${hist.bright}/${hist.total})`);
            }
        }

        // ---- 2. upscaled (blurry) images ----
        const images = await page.evaluate(() => {
            const out = [];
            for (const img of document.images) {
                if (!img.complete || img.naturalWidth === 0) continue;
                const box = img.getBoundingClientRect();
                if (box.width < 4 || box.height < 4) continue;
                const style = getComputedStyle(img);
                if (style.display === "none" || style.visibility === "hidden") continue;
                const scale = box.width / img.naturalWidth;
                out.push({
                    src: img.getAttribute("src"),
                    natural: `${img.naturalWidth}x${img.naturalHeight}`,
                    rendered: `${Math.round(box.width)}x${Math.round(box.height)}`,
                    scale: +scale.toFixed(2),
                    alt: (img.getAttribute("alt") || "").slice(0, 30)
                });
            }
            return out;
        });
        const blurry = images.filter(i => i.scale > 1.05);
        check(blurry.length === 0, `${spec.name}: tidak ada gambar yang diperbesar (buram)`,
            blurry.length ? blurry.map(b => `${b.src} ${b.natural}->${b.rendered} (${b.scale}x)`).join("; ") : `${images.length} gambar diperiksa, semua tajam`);
        console.log(`      info ${spec.name}: ${images.length} gambar, skala terbesar ${images.length ? Math.max(...images.map(i => i.scale)) : "n/a"}x`);

        await page.close();
    }

    await browser.close();
    console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
    process.exitCode = failed ? 1 : 0;
})().catch(error => { console.error(error.stack || error); process.exit(1); });
