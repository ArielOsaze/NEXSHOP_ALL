/* Lacak sumber persis TypeError "reading 'total'".
 *
 * KENAPA PERLU DILACAK
 *   Pesannya hanya "Cannot read properties of undefined (reading 'total')".
 *   Ada belasan tempat membaca `.total` di dashboard.js. Menebak satu per
 *   satu lalu menambal semuanya adalah cara yang salah: sebagian besar
 *   jalur itu tidak pernah dijalankan, dan menambal yang tidak salah malah
 *   menyembunyikan bug aslinya.
 *
 * CARA
 *   Pasang getter yang melempar stack trace pada `total` di Object.prototype?
 *   Terlalu berisiko. Lebih baik: catat stack trace dari error yang benar
 *   terjadi, lalu tampilkan fungsi mana yang memicunya.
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

    /* Tangkap stack trace lengkap, bukan hanya pesan. */
    const jejak = [];
    page.on("pageerror", (e) => {
        jejak.push({ pesan: String(e.message).slice(0, 120), stack: String(e.stack || "").split("\n").slice(0, 6).join("\n") });
    });

    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
        sessionStorage.setItem("nexshop-admin-token", "mock");
        sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
        sessionStorage.setItem("nexshop_admin_last_activity", String(Date.now()));
    });
    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 3000));

    console.log("════════ ERROR SAAT HALAMAN DIMUAT (dashboard) ════════");
    if (!jejak.length) console.log("  tidak ada");
    for (const j of jejak) {
        console.log("  pesan:", j.pesan);
        console.log("  stack:\n    " + j.stack.replace(/\n/g, "\n    "));
        console.log();
    }

    /* Lalu pindah ke beberapa view untuk melihat mana yang memicu. */
    for (const v of ["topup", "ratings", "orders", "stats", "dashboard"]) {
        jejak.length = 0;
        await page.evaluate((vv) => {
            const link = document.querySelector(`#sidebarNav .nav-link[data-view="${vv}"]`);
            if (link) link.click();
            else if (typeof switchView === "function") switchView(vv);
        }, v);
        await new Promise((r) => setTimeout(r, 2500));
        console.log(`════════ view: ${v} ════════`);
        if (!jejak.length) console.log("  tidak ada error");
        for (const j of jejak) {
            console.log("  pesan:", j.pesan);
            console.log("  stack:\n    " + j.stack.replace(/\n/g, "\n    "));
        }
    }

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
