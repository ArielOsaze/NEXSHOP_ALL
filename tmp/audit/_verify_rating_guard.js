/* Buktikan penjaga "RATING_NOT_SETUP" benar-benar bekerja.
 *
 * KEADAAN YANG DIUJI
 *   Migration 002_create_topup_ratings.sql belum dijalankan di Supabase, jadi
 *   GET /api/ratings/admin menjawab 503 dengan `{ code: "RATING_NOT_SETUP" }`
 *   dan TANPA `data` maupun `meta`.
 *
 *   Sebelum diperbaiki, panel rating menampilkan pesan mentah
 *   "Error: Cannot read properties of undefined (reading 'total')" - yang
 *   tidak memberi tahu admin apa yang harus dilakukan.
 *
 * YANG DIHARAPKAN SEKARANG
 *   Pesan yang menjelaskan penyebabnya + langkah perbaikannya, tanpa error
 *   konsol, dan tombol navigasi halaman dalam keadaan mati (tidak bisa
 *   diklik ke halaman yang tidak ada).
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
    "/products": [], "/orders": []
};

(async () => {
    const server = http.createServer((req, res) => {
        const u = new URL(req.url, "http://localhost");
        if (u.pathname.startsWith("/api/")) {
            const p = u.pathname.replace(/^\/api/, "");

            /* Tiru jawaban 503 saat migration belum dijalankan. */
            if (p.startsWith("/ratings/admin")) {
                res.writeHead(503, { "Content-Type": "application/json" });
                return res.end(JSON.stringify({
                    code: "RATING_NOT_SETUP",
                    message: "Fitur ulasan belum di-setup."
                }));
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
    const errs = [];
    page.on("pageerror", (e) => errs.push("PAGEERROR " + String(e.message).slice(0, 110)));
    page.on("console", (m) => {
        const x = m.text();
        if (m.type() === "error" && !/Content Security|turnstile|Failed to load resource|503/i.test(x)) errs.push(x.slice(0, 120));
    });

    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
        sessionStorage.setItem("nexshop-admin-token", "mock");
        sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
        sessionStorage.setItem("nexshop_admin_last_activity", String(Date.now()));
    });
    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 2500));

    await page.evaluate(() => {
        const link = document.querySelector('#sidebarNav .nav-link[data-view="ratings"]');
        if (link) link.click();
        else if (typeof switchView === "function") switchView("ratings");
    });
    await new Promise((r) => setTimeout(r, 3000));

    const out = await page.evaluate(() => {
        const tb = document.getElementById("adminRatingsTbody");
        const info = document.getElementById("ratingPageInfo");
        const prev = document.getElementById("btnRatingPrev");
        const next = document.getElementById("btnRatingNext");
        return {
            isiTabel: tb ? tb.textContent.replace(/\s+/g, " ").trim().slice(0, 190) : null,
            infoHalaman: info ? info.textContent.trim() : null,
            prevDisabled: prev ? prev.disabled : null,
            nextDisabled: next ? next.disabled : null
        };
    });

    console.log("════════ PANEL RATING saat migration belum dijalankan ════════");
    console.log("  isi tabel     :", JSON.stringify(out.isiTabel));
    console.log("  info halaman  :", JSON.stringify(out.infoHalaman));
    console.log("  tombol prev   :", out.prevDisabled === true ? "mati (benar)" : "AKTIF (bug)");
    console.log("  tombol next   :", out.nextDisabled === true ? "mati (benar)" : "AKTIF (bug)");
    console.log("  error konsol  :", errs.length ? errs.join(" | ") : "tidak ada");

    const bersih = errs.length === 0;
    const dijelaskan = /migration|belum di-setup/i.test(out.isiTabel || "");
    const tombolMati = out.prevDisabled === true && out.nextDisabled === true;
    console.log("\n  KESIMPULAN:", bersih && dijelaskan && tombolMati
        ? "penjaga bekerja: dijelaskan, tanpa error, tombol mati"
        : `perlu diperiksa (bersih=${bersih} dijelaskan=${dijelaskan} tombolMati=${tombolMati})`);

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
