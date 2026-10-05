/* Kenapa tab layanan bertabrakan dengan "Tujuan" pada 1024px?
 *
 * LAPORAN TEST
 *   service @1024: button.mkt-buy__tab "PLN1" X dt "Tujuan" (tinta bertumpuk 9x10px)
 *                  button.mkt-buy__tab "Pulsa19" X dt "Tujuan" (tinta bertumpuk 22x7px)
 *
 * YANG DIPERIKSA
 *   1. Kotak tab bar dan kotak <dt> — berapa posisinya, apakah benar tumpang tindih.
 *   2. Apakah tab bar punya scrollbar horizontal (overflow-x: auto) yang
 *      memakan tinggi, atau kontennya benar-benar meluber keluar.
 *   3. Apakah masalahnya tinggi baris (min-height) atau pembungkusan.
 */
const fs = require("fs");
const path = require("path");
const http = require("http");
const puppeteer = require(path.join(__dirname, "..", "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const chrome = ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"].find(fs.existsSync);
const FRONTEND = path.join(__dirname, "..", "..", "nexshop-frontend");

const CSP = [
    "default-src 'self'",
    "script-src 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com",
    "script-src-attr 'none'",
    "style-src-elem 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com 'unsafe-inline'",
    "style-src-attr 'none'",
    "font-src 'self' data: https://cdn.jsdelivr.net https://cdnjs.cloudflare.com",
    "img-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'"
].join("; ");

/* Katalog e-wallet dengan BANYAK faset supaya tabnya benar-benar meluber. */
const OPS = [];
for (let i = 1; i <= 9; i++) {
    OPS.push({
        id: "op" + i,
        name: i === 1 ? "Dana" : i === 2 ? "OVO" : i === 3 ? "GoPay" : i === 4 ? "ShopeePay" : `Pulsa${i}`,
        category: i <= 4 ? "E-Wallet" : i === 5 ? "PLN" : "Pulsa",
        logo: "", product_count: 10 + i, min_price: 5000 + i * 1000
    });
}

const MOCK = {
    "/topup/catalog/operators": { items: OPS, data: OPS, total: OPS.length, has_more: false, categories: [{ name: "E-Wallet", count: 4 }, { name: "PLN", count: 1 }, { name: "Pulsa", count: 4 }] },
    "/settings/store": { store_name: "NexShop", contact_whatsapp: "628123456789" },
    "/settings/public": { site_name: "NexShop" },
    "/notifications": { notifications: [], unread: 0 }
};

(async () => {
    const server = http.createServer((req, res) => {
        const u = new URL(req.url, "http://localhost");
        if (u.pathname.startsWith("/api/")) {
            const p = u.pathname.replace(/^\/api/, "");
            const hit = Object.keys(MOCK).find((k) => p === k || p.startsWith(k));
            res.writeHead(200, { "Content-Type": "application/json" });
            return res.end(JSON.stringify(hit ? MOCK[hit] : { success: true, data: [], items: [] }));
        }
        let f = decodeURIComponent(u.pathname);
        if (f === "/marketplace" || /^\/marketplace\/[\w-]+$/.test(f)) f = "/marketplace.html";
        const full = path.join(FRONTEND, f);
        if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) return res.writeHead(404).end();
        const e = path.extname(full);
        const t = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf" };
        const hdr = { "Content-Type": t[e] || "application/octet-stream" };
        if (e === ".html") hdr["Content-Security-Policy"] = CSP;
        res.writeHead(200, hdr).end(fs.readFileSync(full));
    });
    await new Promise((r) => server.listen(3000, r));

    const browser = await puppeteer.launch({ headless: true, executablePath: chrome, protocolTimeout: 180000, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1024, height: 900 });
    await page.goto("http://localhost:3000/marketplace/e-wallet", { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 3500));

    const out = await page.evaluate(() => {
        const R = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom) }; };
        const tabs = document.getElementById("mktBuyTabs");
        const dt = [...document.querySelectorAll("dt")].find((d) => /Tujuan/i.test(d.textContent));
        const tabsBox = tabs ? R(tabs) : null;
        const dtBox = dt ? R(dt) : null;

        /* Apakah tabs benar-benar menggulir? */
        let scroll = null;
        if (tabs) {
            const cs = getComputedStyle(tabs);
            scroll = {
                scrollW: tabs.scrollWidth, clientW: tabs.clientWidth,
                scrollH: tabs.scrollHeight, clientH: tabs.clientHeight,
                overflowX: cs.overflowX, overflowY: cs.overflowY,
                maskImage: cs.maskImage ? cs.maskImage.slice(0, 40) : "none",
                hasScrollbar: tabs.offsetHeight - tabs.clientHeight > 1
            };
        }

        /* Semua tab: apakah ada yang keluar dari kotak tab bar? */
        const tabBoxes = tabs ? [...tabs.querySelectorAll(".mkt-buy__tab")].map((t) => ({ text: t.textContent.replace(/\s+/g, " ").trim().slice(0, 12), ...R(t) })) : [];
        const keluar = tabsBox ? tabBoxes.filter((t) => t.bottom > tabsBox.bottom + 1) : [];

        /* Ringkasan: apakah <dt> ada di dalam panel yang posisinya bertabrakan? */
        const panel = dt ? dt.closest(".mkt-summary, .mkt-buy__aside, aside") : null;

        return {
            tabsBox, dtBox, scroll, keluar,
            tabCount: tabBoxes.length,
            tabTexts: tabBoxes.map((t) => t.text),
            panelBox: panel ? R(panel) : null,
            panelClass: panel ? String(panel.className).slice(0, 50) : null,
            /* Berapa tab yang muat tanpa menggulir? */
            tabBarH: tabsBox ? tabsBox.h : null
        };
    });

    console.log(JSON.stringify(out, null, 2));

    await page.screenshot({ path: path.join(__dirname, "tab-collision-1024.png"), fullPage: false });
    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
