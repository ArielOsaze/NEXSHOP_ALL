/* Are the two reported collisions real?
 *
 * A) hero kicker vs the accent span — an inline box is as tall as the font's
 *    ascent+descent, which can exceed the line box, so two text boxes can
 *    "intersect" while no ink touches. Decide it with pixels: find the ink
 *    rows of each element and check whether a clear gap separates them.
 *
 * B) the NexBot bubble — decide whether it is genuinely visible and genuinely
 *    painted under page content, by reading its rect, its stacking context,
 *    and the element that actually wins the hit test at its centre.
 *
 * Usage on VPS: node regtest/_diag_collisions.js
 */
const fs = require("fs");
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(fs.existsSync);

(async () => {
    if (!chrome) throw new Error("Chrome/Chromium tidak ditemukan di VPS");
    const browser = await puppeteer.launch({ headless: true, executablePath: chrome, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    for (const width of [1440, 375]) {
        const page = await browser.newPage();
        await page.setViewport({ width, height: 900, isMobile: width < 900, hasTouch: width < 900 });
        await page.goto("https://nexshop.cloud/marketplace", { waitUntil: "domcontentloaded", timeout: 90000 });
        await page.waitForSelector(".cat-btn", { timeout: 30000 });
        const consent = await page.$("[data-cookie-choice='essential']");
        if (consent) {
            const shown = await consent.evaluate(el => el.getBoundingClientRect().height > 0);
            if (shown) await consent.click();
        }
        await new Promise(r => setTimeout(r, 1200));

        console.log(`\n================ @${width} ================`);

        // ---- A) hero kicker vs accent span ----
        const hero = await page.evaluate(() => {
            const rect = el => { const b = el.getBoundingClientRect(); return { top: +b.top.toFixed(1), bottom: +b.bottom.toFixed(1), left: +b.left.toFixed(1), right: +b.right.toFixed(1), h: +b.height.toFixed(1) }; };
            const kicker = document.querySelector(".mkt-hero-kicker");
            const h1 = document.querySelector("#mktHeroTitle");
            const accent = document.querySelector(".mkt-hero-accent");
            const ks = getComputedStyle(kicker), hs = getComputedStyle(h1);
            // The line box of the h1 text, from a range over the text node.
            const range = document.createRange();
            range.selectNodeContents(h1.firstChild); // "Cari layanan, "
            const lineRect = range.getBoundingClientRect();
            return {
                kicker: rect(kicker), h1: rect(h1), accent: rect(accent),
                lineRect: { top: +lineRect.top.toFixed(1), bottom: +lineRect.bottom.toFixed(1) },
                kickerLineHeight: ks.lineHeight, kickerFont: ks.fontSize,
                h1LineHeight: hs.lineHeight, h1Font: hs.fontSize
            };
        });
        console.log("A) hero boxes");
        console.log(`   kicker  ${JSON.stringify(hero.kicker)}  (font ${hero.kickerFont}, line-height ${hero.kickerLineHeight})`);
        console.log(`   h1      ${JSON.stringify(hero.h1)}  (font ${hero.h1Font}, line-height ${hero.h1LineHeight})`);
        console.log(`   accent  ${JSON.stringify(hero.accent)}`);
        console.log(`   h1 first text-node line box ${JSON.stringify(hero.lineRect)}`);
        console.log(`   kicker.bottom ${hero.kicker.bottom} vs h1.top ${hero.h1.top} -> block gap ${(hero.h1.top - hero.kicker.bottom).toFixed(1)}px`);

        // Ink test: capture the hero, then find which rows contain dark pixels
        // inside the kicker's horizontal band.
        const clip = {
            x: Math.max(0, Math.round(hero.kicker.left) - 4),
            y: Math.max(0, Math.round(hero.kicker.top) - 8),
            width: Math.min(width - Math.round(hero.kicker.left) + 4, 900),
            height: Math.round(hero.h1.bottom - hero.kicker.top) + 16
        };
        const shot = await page.screenshot({ clip, encoding: "base64" });
        const inkRows = await page.evaluate(async (dataUrl, clipBox) => {
            const img = new Image();
            img.src = "data:image/png;base64," + dataUrl;
            await img.decode();
            const c = document.createElement("canvas");
            c.width = img.width; c.height = img.height;
            const ctx = c.getContext("2d", { willReadFrequently: true });
            ctx.drawImage(img, 0, 0);
            const { data } = ctx.getImageData(0, 0, c.width, c.height);
            // "ink" = a pixel clearly darker than the light paper
            const rows = [];
            for (let y = 0; y < c.height; y += 1) {
                let ink = 0;
                for (let x = 0; x < c.width; x += 1) {
                    const i = (y * c.width + x) * 4;
                    const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
                    if (lum < 200) ink += 1;
                }
                rows.push(ink);
            }
            // group consecutive ink rows into bands
            const bands = [];
            let start = -1;
            for (let y = 0; y < rows.length; y += 1) {
                if (rows[y] > 0 && start === -1) start = y;
                if ((rows[y] === 0 || y === rows.length - 1) && start !== -1) {
                    bands.push({ from: start, to: y - 1 });
                    start = -1;
                }
            }
            return { bands, height: c.height, width: c.width, clipTop: clipBox.y };
        }, shot, clip);
        console.log(`   ink bands (y relatif ke clip, clip mulai di ${clip.y}):`);
        for (const b of inkRows.bands) console.log(`      baris ${b.from}-${b.to}  (tinggi ${b.to - b.from + 1}px, absolut ${clip.y + b.from}-${clip.y + b.to})`);

        // ---- B) NexBot bubble ----
        const bot = await page.evaluate(() => {
            const bubble = document.querySelector("#nexbotSpeechBubble");
            const text = document.querySelector("#nexbotSpeechText");
            if (!bubble || !text) return { present: false };
            const info = el => {
                const b = el.getBoundingClientRect();
                const s = getComputedStyle(el);
                return {
                    rect: { top: +b.top.toFixed(1), left: +b.left.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) },
                    opacity: s.opacity, display: s.display, visibility: s.visibility,
                    position: s.position, zIndex: s.zIndex, pointerEvents: s.pointerEvents
                };
            };
            const wrapper = bubble.parentElement;
            const cx = info(bubble).rect.left + info(bubble).rect.w / 2;
            const cy = info(bubble).rect.top + info(bubble).rect.h / 2;
            const hit = (cx > 0 && cy > 0 && cx < innerWidth && cy < innerHeight) ? document.elementFromPoint(cx, cy) : null;
            return {
                present: true,
                hiddenClass: bubble.classList.contains("is-hidden"),
                bubble: info(bubble),
                text: info(text),
                wrapper: { cls: wrapper.className, ...info(wrapper) },
                hitAtCentre: hit ? `${hit.tagName.toLowerCase()}.${(typeof hit.className === "string" ? hit.className.split(/\s+/)[0] : "")}` : null,
                viewport: { w: innerWidth, h: innerHeight }
            };
        });
        console.log("\nB) NexBot bubble");
        if (!bot.present) console.log("   tidak ada di halaman");
        else {
            console.log(`   is-hidden: ${bot.hiddenClass}`);
            console.log(`   bubble ${JSON.stringify(bot.bubble)}`);
            console.log(`   text   ${JSON.stringify(bot.text)}`);
            console.log(`   wrapper .${bot.wrapper.cls} pos=${bot.wrapper.position} z=${bot.wrapper.zIndex} opacity=${bot.wrapper.opacity}`);
            console.log(`   elemen yang menang hit-test di tengah bubble: ${bot.hitAtCentre}`);
        }
        await page.close();
    }

    await browser.close();
})().catch(error => { console.error(error.stack || error); process.exit(1); });
