/* Dari mana 487px hero mobile berasal?
 *
 * BATAS TEST: hero mobile-375 harus <= 340px.
 *   Sebelum perubahan saya: 366px (sudah gagal)
 *   Sesudah saya menambah baris pintasan: 487px (lebih gagal)
 *
 * Jadi ada dua hal: kelebihan bawaan 26px, dan tambahan 121px dari saya.
 * Keduanya diukur per komponen supaya pemadatan tepat sasaran, bukan menebak.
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

const OPS = [];
for (let i = 1; i <= 12; i++) {
    OPS.push({ id: "op" + i, name: `Layanan ${i}`, category: i <= 4 ? "E-Wallet" : i <= 8 ? "Pulsa" : "Voucher Game", logo: "", product_count: 8 + i, min_price: 5000 + i * 500 });
}
const MOCK = {
    "/topup/catalog/operators": { items: OPS, data: OPS, total: OPS.length, has_more: false, categories: [{ name: "E-Wallet", count: 4 }, { name: "Pulsa", count: 4 }, { name: "Voucher Game", count: 4 }] },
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
    await page.setViewport({ width: 375, height: 844 });
    await page.goto("http://localhost:3000/marketplace", { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 3500));

    const out = await page.evaluate(() => {
        const hero = document.querySelector(".mkt-hero");
        if (!hero) return { error: "hero tidak ditemukan" };
        const R = (el) => { const r = el.getBoundingClientRect(); return { y: Math.round(r.top), h: Math.round(r.height) }; };
        const cs = getComputedStyle(hero);

        /* Setiap anak langsung hero, berurutan. */
        const anak = [...hero.children].map((c) => ({
            tag: c.tagName,
            cls: String(c.className || "").slice(0, 40),
            ...R(c),
            teks: (c.textContent || "").trim().replace(/\s+/g, " ").slice(0, 34)
        }));

        /* Kalau ada wadah di dalamnya (mis. .mkt-hero-copy), rincikan juga. */
        const dalam = [];
        for (const wadah of hero.querySelectorAll(".mkt-hero-copy, .mkt-banking-actions")) {
            for (const c of wadah.children) {
                dalam.push({
                    wadah: String(wadah.className).slice(0, 26),
                    tag: c.tagName,
                    cls: String(c.className || "").slice(0, 36),
                    ...R(c),
                    teks: (c.textContent || "").trim().replace(/\s+/g, " ").slice(0, 30)
                });
            }
        }

        return {
            hero: R(hero),
            padding: { top: cs.paddingTop, bottom: cs.paddingBottom, left: cs.paddingLeft },
            gap: cs.rowGap || cs.gap,
            marginBlock: cs.marginTop + " / " + cs.marginBottom,
            anak,
            dalam,
            batas: 340
        };
    });

    console.log(JSON.stringify(out, null, 2));

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
