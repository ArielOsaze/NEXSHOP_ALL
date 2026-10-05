/* Render marketplace.html dengan CSP produksi + API mock, lalu ukur.
 *
 * YANG DIUKUR
 *   1. Pintasan baru (.mkt-banking-actions) benar-benar tampil dan tautannya
 *      menuju URL yang didukung (?q=).
 *   2. Chip "Dana" memakai ikon dompet, bukan petir.
 *   3. Tidak ada tumpang tindih antar blok di desktop dan ponsel.
 *   4. Tidak ada overflow horizontal di ponsel.
 *   5. Ikon Font Awesome benar-benar tergambar (bukan kotak kosong).
 */
const fs = require("fs");
const path = require("path");
const http = require("http");
const puppeteer = require(path.join(__dirname, "..", "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const chrome = ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"].find(fs.existsSync);
const FRONTEND = path.join(__dirname, "..", "..", "nexshop-frontend");
const PORT = 3000;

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

/* Mock yang cukup untuk membuat katalog marketplace terisi. */
const OPERATORS = [
    { id: "op1", name: "Mobile Legends", category: "Voucher Game", logo: "", product_count: 12, min_price: 5000 },
    { id: "op2", name: "Free Fire", category: "Voucher Game", logo: "", product_count: 8, min_price: 4000 },
    { id: "op3", name: "Telkomsel", category: "Pulsa", logo: "", product_count: 20, min_price: 2000 },
    { id: "op4", name: "Token PLN", category: "Token PLN", logo: "", product_count: 6, min_price: 20000 }
];

const MOCK = {
    "/marketplace/operators": { success: true, data: OPERATORS, items: OPERATORS, total: OPERATORS.length },
    "/marketplace/catalog": { success: true, data: OPERATORS, items: OPERATORS, total: OPERATORS.length },
    "/operators": { success: true, data: OPERATORS, items: OPERATORS },
    "/settings/public": { site_name: "NexShop" },
    "/settings/me": { id: "u1", fullname: "Budi", role: "customer" },
    "/notifications": { notifications: [], unread: 0 },
    "/promos": { success: true, data: [], items: [] }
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
        if (f === "/marketplace") f = "/marketplace.html";
        const full = path.join(FRONTEND, f);
        if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) return res.writeHead(404).end();
        const e = path.extname(full);
        const t = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf" };
        const hdr = { "Content-Type": t[e] || "application/octet-stream" };
        if (e === ".html") hdr["Content-Security-Policy"] = CSP;
        res.writeHead(200, hdr).end(fs.readFileSync(full));
    });
    await new Promise((r) => server.listen(PORT, r));

    const browser = await puppeteer.launch({ headless: true, executablePath: chrome, protocolTimeout: 180000, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    for (const [label, w, h] of [["desktop", 1440, 1000], ["mobile", 390, 844]]) {
        const page = await browser.newPage();
        const errs = [];
        page.on("pageerror", (e) => errs.push("PAGEERROR " + String(e).slice(0, 100)));
        page.on("console", (m) => { if (m.type() === "error" && !/Content Security|turnstile|Failed to load resource/i.test(m.text())) errs.push(m.text().slice(0, 110)); });

        await page.setViewport({ width: w, height: h });
        await page.goto(`http://localhost:${PORT}/marketplace`, { waitUntil: "networkidle2", timeout: 90000 });
        await new Promise((r) => setTimeout(r, 3000));

        const out = await page.evaluate(() => {
            const R = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; };

            /* Pintasan baru. */
            const nav = document.querySelector(".mkt-banking-actions");
            const links = nav ? [...nav.querySelectorAll("a")].map((a) => ({ text: a.textContent.replace(/\s+/g, " ").trim().slice(0, 24), href: a.getAttribute("href"), box: R(a), visible: a.getBoundingClientRect().height > 10 })) : [];

            /* Chip saran: ikon apa yang dipakai "Dana". */
            const chips = [...document.querySelectorAll(".mkt-hero-chips button")].map((b) => ({ text: b.textContent.trim(), icon: b.querySelector("i")?.className || "" }));

            /* Ikon FA benar-benar tergambar? */
            const faLoaded = document.fonts.check('900 16px "Font Awesome 6 Free"');
            const iconProbe = [];
            for (const i of document.querySelectorAll(".mkt-hero-chips i, .mkt-banking-action i")) {
                const r = i.getBoundingClientRect();
                iconProbe.push({ cls: String(i.className).slice(0, 34), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 });
            }

            /* Tumpang tindih antar blok besar. */
            const blocks = [...document.querySelectorAll(".mkt-hero, .mkt-trust-panel, .mkt-category-heading, .mkt-buy__panel, .mkt-track, .mkt-help")];
            const boxes = blocks.map((b) => ({ name: b.className.split(" ")[0], ...R(b) })).filter((b) => b.w > 0 && b.h > 0);
            const overlaps = [];
            for (let i = 0; i < boxes.length; i++) {
                for (let j = i + 1; j < boxes.length; j++) {
                    const a = boxes[i], b = boxes[j];
                    const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
                    const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
                    if (ox > 4 && oy > 4) overlaps.push(`${a.name} x ${b.name} (${ox}x${oy}px)`);
                }
            }

            /* Overflow horizontal. */
            const scrollW = document.documentElement.scrollWidth;
            const clientW = document.documentElement.clientWidth;
            const escapees = [];
            if (scrollW > clientW + 1) {
                for (const el of document.querySelectorAll("body *")) {
                    const r = el.getBoundingClientRect();
                    if (r.right > clientW + 2 && r.width > 20) escapees.push({ tag: el.tagName, cls: String(el.className || "").slice(0, 34), right: Math.round(r.right) });
                }
            }

            return { nav: { exists: !!nav, links }, chips, faLoaded, iconProbe, overlaps, overflow: { scrollW, clientW, escapees: escapees.slice(0, 5) } };
        });

        out.consoleErrors = errs;
        console.log(`\n════════ ${label.toUpperCase()} (${w}x${h}) ════════`);
        console.log("  pintasan ada   :", out.nav.exists);
        for (const l of out.nav.links) console.log(`      ${l.text.padEnd(26)} -> ${String(l.href).padEnd(28)} ${l.visible ? "tampil " + l.box.w + "x" + l.box.h : "TIDAK TAMPIL"}`);
        console.log("  chip saran     :");
        for (const c of out.chips) console.log(`      ${c.text.padEnd(14)} ikon=${c.icon}`);
        console.log("  font FA siap   :", out.faLoaded);
        console.log("  ikon terukur   :", out.iconProbe.map((i) => `${i.cls.split(" ").pop()} ${i.w}x${i.h}`).join(", "));
        console.log("  tumpang tindih :", out.overlaps.length ? out.overlaps.join("; ") : "tidak ada");
        console.log("  overflow       :", out.overflow.scrollW > out.overflow.clientW + 1 ? `YA ${out.overflow.scrollW}>${out.overflow.clientW} ${JSON.stringify(out.overflow.escapees)}` : "tidak ada");
        console.log("  error konsol   :", out.consoleErrors.length ? out.consoleErrors.join(" | ") : "tidak ada");

        await page.screenshot({ path: path.join(__dirname, `mkt-${label}.png`), fullPage: false });
        await page.close();
    }

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
