/* Ukur tabrakan tab layanan di PRODUKSI pada 1024px.
 *
 * Test produksi melaporkan:
 *   service @1024: button.mkt-buy__tab "PLN1" X dt "Tujuan" (tinta bertumpuk 9x10px)
 *   service @1024: button.mkt-buy__tab "Pulsa19" X dt "Tujuan" (tinta bertumpuk 22x7px)
 *
 * Tapi mock lokal tidak menunjukkan tumpang tindih. Bedanya: produksi punya
 * katalog nyata dengan jumlah faset berbeda, jadi bar tabnya bisa lebih lebar.
 * Karena itu diukur apa adanya dari produksi, bukan dari tiruan.
 */
const fs = require("fs");
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const chrome = ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"].find(fs.existsSync);

(async () => {
    const browser = await puppeteer.launch({ headless: true, executablePath: chrome, protocolTimeout: 240000, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    for (const w of [1024, 1100, 1280]) {
        const page = await browser.newPage();
        await page.setViewport({ width: w, height: 900 });
        await page.goto("https://nexshop.cloud/marketplace/e-wallet", { waitUntil: "networkidle2", timeout: 120000 });
        await new Promise((r) => setTimeout(r, 4000));

        const out = await page.evaluate(() => {
            const R = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom) }; };
            const tabs = document.getElementById("mktBuyTabs");
            const dt = [...document.querySelectorAll("dt")].find((d) => /Tujuan/i.test(d.textContent));
            const panel = dt ? dt.closest(".mkt-summary") : null;

            const tabBoxes = tabs ? [...tabs.querySelectorAll(".mkt-buy__tab")].map((t) => ({ text: t.textContent.replace(/\s+/g, " ").trim().slice(0, 14), ...R(t) })) : [];
            const tabsBox = tabs ? R(tabs) : null;
            const dtBox = dt ? R(dt) : null;
            const panelBox = panel ? R(panel) : null;

            /* Tabrakan: kotak tab vs kotak dt. */
            const tabrakan = [];
            if (dtBox) {
                for (const t of tabBoxes) {
                    const ox = Math.min(t.right, dtBox.right) - Math.max(t.x, dtBox.x);
                    const oy = Math.min(t.bottom, dtBox.bottom) - Math.max(t.y, dtBox.y);
                    if (ox > 0 && oy > 0) tabrakan.push({ tab: t.text, ox, oy, tabBox: t, dtBox });
                }
            }

            /* Apakah tab keluar dari kotak bar tabnya? */
            const keluar = tabsBox ? tabBoxes.filter((t) => t.right > tabsBox.right + 1 || t.bottom > tabsBox.bottom + 1) : [];

            /* Apakah bar tab dan panel ringkasan berada di kolom yang sama
               (bertumpuk) atau berdampingan? */
            const bertumpukDenganPanel = tabsBox && panelBox
                ? (Math.min(tabsBox.right, panelBox.right) - Math.max(tabsBox.x, panelBox.x) > 0)
                : null;

            return {
                tabsBox, dtBox, panelBox,
                tabCount: tabBoxes.length,
                tabTexts: tabBoxes.map((t) => t.text),
                tabsRight: tabsBox ? tabsBox.right : null,
                panelLeft: panelBox ? panelBox.x : null,
                selisih: tabsBox && panelBox ? panelBox.x - tabsBox.right : null,
                tabrakan,
                keluar: keluar.map((k) => k.text),
                bertumpukDenganPanel,
                scroll: tabs ? { scrollW: tabs.scrollWidth, clientW: tabs.clientWidth, overflowX: getComputedStyle(tabs).overflowX } : null
            };
        });

        console.log(`\n════════ ${w}px ════════`);
        console.log("  bar tab   :", JSON.stringify(out.tabsBox), "tab:", out.tabCount, out.tabTexts.join(" | "));
        console.log("  panel     :", JSON.stringify(out.panelBox));
        console.log("  dt Tujuan :", JSON.stringify(out.dtBox));
        console.log("  selisih tepi kanan bar-tab ke tepi kiri panel:", out.selisih, "px");
        console.log("  scroll    :", JSON.stringify(out.scroll));
        console.log("  tab keluar dari bar:", out.keluar.length ? out.keluar.join(", ") : "tidak");
        console.log("  TABRAKAN  :", out.tabrakan.length ? out.tabrakan.map((t) => `${t.tab} tumpang ${t.ox}x${t.oy}px`).join("; ") : "tidak ada");

        await page.close();
    }

    await browser.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
