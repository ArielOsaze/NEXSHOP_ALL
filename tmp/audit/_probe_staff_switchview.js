/* Apakah jalur Cmd+K memanggil endpoint admin-only untuk staff?
 *
 * DUA JALUR PERPINDAHAN VIEW
 *   Dashboard ini punya dua tempat yang menangani perpindahan view:
 *     - event listener pada tautan nav (sidebar)  -> PUNYA penjaga staff
 *     - fungsi switchView()                        -> dipakai Cmd+K & tombol pintasan
 *   Keduanya menjalankan blok yang sama, tapi hanya satu yang menjaga staff.
 *
 *   Verifikasi sebelumnya mengklik tautan sidebar, jadi yang teruji adalah
 *   jalur berpenjaga - dan hasilnya memang bersih. Pertanyaannya: bagaimana
 *   kalau staff memakai Cmd+K?
 *
 * YANG DIUKUR
 *   Panggilan ke /topup/admin/balance saat staff berpindah ke view topup
 *   lewat switchView() langsung (jalur yang sama dengan Cmd+K).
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

const STAFF = { id: 7, fullname: "Staff Uji", email: "staff@b.test", role: "staff", email_verified: true };

const MOCK = {
    "/settings/me": STAFF,
    "/settings/security-pin": { configured: true },
    "/notifications": { notifications: [], unread: 0 },
    "/admin/stats/system-health": { status: "online", memory: { heap_used_mb: 42 }, node_version: "v20.11.0", uptime_seconds: 7200, database: { latency_ms: 12 } },
    "/admin/stats/overview": { total_revenue: 1000, revenue_series: [] },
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
    const balanceCalls = [];
    const statusTerakhir = [];

    const server = http.createServer((req, res) => {
        const u = new URL(req.url, "http://localhost");
        if (u.pathname.startsWith("/api/")) {
            const p = u.pathname.replace(/^\/api/, "");
            if (p === "/topup/admin/balance") {
                balanceCalls.push(Date.now());
                statusTerakhir.push("403");
                res.writeHead(403, { "Content-Type": "application/json" });
                return res.end(JSON.stringify({ message: "Akses ditolak." }));
            }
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
    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
        sessionStorage.setItem("nexshop-admin-token", "mock");
        sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
        sessionStorage.setItem("nexshop_admin_last_activity", String(Date.now()));
    });
    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 2500));

    const peran = await page.evaluate(() => document.getElementById("roleBadge")?.textContent?.trim() || "?");
    console.log("peran terdeteksi:", peran);

    /* JALUR A: klik tautan sidebar (berpenjaga) */
    balanceCalls.length = 0;
    await page.evaluate(() => document.querySelector('#sidebarNav .nav-link[data-view="topup"]')?.click());
    await new Promise((r) => setTimeout(r, 2500));
    const jalurA = balanceCalls.length;

    /* JALUR B: switchView langsung - jalur yang sama dengan Cmd+K */
    balanceCalls.length = 0;
    const bisaPanggil = await page.evaluate(() => {
        if (typeof switchView !== "function") return false;
        switchView("topup");
        return true;
    });
    await new Promise((r) => setTimeout(r, 2500));
    const jalurB = balanceCalls.length;

    console.log("\n════════ HASIL ════════");
    console.log("  jalur A - klik sidebar   :", jalurA, "panggilan ke /topup/admin/balance", jalurA === 0 ? "(benar, staff dijaga)" : "(BUG: staff memanggil endpoint admin)");
    console.log("  jalur B - switchView/Cmd+K:", jalurB, "panggilan ke /topup/admin/balance", jalurB === 0 ? "(benar)" : "(BUG: staff memanggil endpoint admin)");
    console.log("  switchView bisa dipanggil :", bisaPanggil);

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
