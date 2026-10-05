/* Tangkap stack trace PERSIS dari error "reading 'total'".
 *
 * KENAPA CARA INI
 *   `page.on("pageerror")` memberi stack yang berguna, tapi di harness lain
 *   errornya tidak muncul sama sekali - artinya ia hanya terpicu pada urutan
 *   tertentu. Untuk menemukannya dengan pasti, error yang tertangkap
 *   dicatat beserta URL berkas dan nomor barisnya.
 *
 *   Dashboard memuat beberapa berkas JS (dashboard.js, catalogSync.js,
 *   editorial.js, reseller.js, webhookRelay.js). Stack trace akan
 *   menunjukkan berkas mana dan baris berapa.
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

const MOCK = {
    "/settings/me": { id: 1, fullname: "Ariel Budi", email: "nexshop.my.id@gmail.com", role: "admin", email_verified: true },
    "/settings/security-pin": { configured: true },
    "/notifications": { notifications: [], unread: 0 },
    "/admin/stats/system-health": { status: "online", memory: { heap_used_mb: 42 }, node_version: "v20.11.0", uptime_seconds: 7200, database: { latency_ms: 12 } },
    "/admin/stats/overview": { total_revenue: 1000, revenue_series: [] },
    "/topup/admin/balance": { data: { saldo: 250000 } },
    "/topup/admin/products": { items: [], total: 0 },
    "/topup/admin/catalog-summary": {
        current: { total: 128, active: 120, inactive: 8, foreign: 0 },
        sync: null,
        categories: { "Games": { total: 40, active: 38 }, "Pulsa": { total: 30, active: 30 } }
    },

    "/topup/admin/orders": { items: [], total: 0 },
    "/products": [], "/orders": []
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
        if (f === "/admin/dashboard") f = "/admin/dashboard.html";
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
    const page = await browser.newPage();

    /* console.error juga ditangkap: loadCatalogSummary memakai console.error
       di blok catch-nya, jadi errornya bisa muncul di sana, bukan sebagai
       pageerror. */
    const semua = [];
    page.on("pageerror", (e) => semua.push({ jenis: "pageerror", pesan: String(e.message), stack: String(e.stack || "") }));
    page.on("console", (m) => {
        const x = m.text();
        if (/total|undefined|TypeError/i.test(x)) semua.push({ jenis: "console." + m.type(), pesan: x.slice(0, 200), stack: "" });
    });

    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
        sessionStorage.setItem("nexshop-admin-token", "mock");
        sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
        sessionStorage.setItem("nexshop_admin_last_activity", String(Date.now()));
    });
    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 4000));

    console.log("════════ SEMUA JEJAK ERROR SETELAH MUAT ════════");
    if (!semua.length) console.log("  tidak ada");
    for (const j of semua) {
        console.log(`  [${j.jenis}] ${j.pesan}`);
        if (j.stack) {
            /* Hanya baris yang menunjuk berkas - itu yang menentukan. */
            const baris = j.stack.split("\n").filter((l) => /https?:\/\/|dashboard|\.js/i.test(l)).slice(0, 4);
            for (const b of baris) console.log("      " + b.trim());
        }
    }

    /* Coba juga pindah ke view yang memuat ringkasan katalog. */
    for (const v of ["topup", "products", "ratings"]) {
        semua.length = 0;
        await page.evaluate((vv) => {
            const l = document.querySelector(`#sidebarNav .nav-link[data-view="${vv}"]`);
            if (l) l.click(); else if (typeof switchView === "function") switchView(vv);
        }, v);
        await new Promise((r) => setTimeout(r, 2500));
        console.log(`\n════════ view: ${v} ════════`);
        if (!semua.length) { console.log("  tidak ada"); continue; }
        for (const j of semua) {
            console.log(`  [${j.jenis}] ${j.pesan}`);
            if (j.stack) {
                const baris = j.stack.split("\n").filter((l) => /https?:\/\/|dashboard|\.js/i.test(l)).slice(0, 4);
                for (const b of baris) console.log("      " + b.trim());
            }
        }
    }

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
