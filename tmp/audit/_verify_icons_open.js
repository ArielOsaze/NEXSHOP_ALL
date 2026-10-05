/* Uji akhir: buka semua grup sidebar, lalu hitung ikon yang tergambar.
 *
 * ALASAN
 *   Hitungan sebelumnya menemukan 26-28 ikon "tidak tergambar", tapi
 *   posisinya saling tumpang tindih — ciri elemen di dalam wadah yang
 *   diciutkan (sidebar accordion `max-height: 0`), bukan ikon rusak.
 *
 *   Supaya tidak menyimpulkan dari posisi saja, grupnya dibuka SATU PER SATU
 *   dan ikon di dalamnya dihitung langsung. Kalau setelah dibuka ikonnya
 *   tergambar, berarti memang hanya terlipat.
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

const MOCK = {
    "/settings/me": { id: "u1", fullname: "Ariel Admin", role: "admin" },
    "/settings/security-pin": { configured: true },
    "/notifications": { notifications: [], unread: 0 },
    "/admin/stats/system-health": { status: "online", memory: { heap_used_mb: 42 }, node_version: "v20.11.0", uptime_seconds: 7200, database: { latency_ms: 12 } },
    "/admin/stats/overview": { total_revenue: 1000, revenue_series: [] },
    "/products": [], "/orders": []
};

(async () => {
    const server = http.createServer((req, res) => {
        const u = new URL(req.url, "http://l");
        if (u.pathname.startsWith("/api/")) {
            const p = u.pathname.replace(/^\/api/, "");
            const h = Object.keys(MOCK).find((k) => p === k || p.startsWith(k));
            res.writeHead(200, { "Content-Type": "application/json" });
            return res.end(JSON.stringify(h ? MOCK[h] : { success: true, data: [], items: [] }));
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
    await new Promise((r) => server.listen(3000, r));

    const browser = await puppeteer.launch({
        headless: true, executablePath: chrome, protocolTimeout: 300000,
        args: ["--no-sandbox", "--disable-dev-shm-usage"]
    });

    for (const theme of ["light", "dark"]) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1400 });
        await page.goto("http://localhost:3000/admin/dashboard", { waitUntil: "domcontentloaded" });
        await page.evaluate((th) => {
            sessionStorage.setItem("nexshop-admin-token", "mock");
            sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
            sessionStorage.setItem("nexshop_admin_last_activity", String(Date.now()));
            localStorage.setItem("nexshop-admin-theme", th);
        }, theme);
        await page.goto("http://localhost:3000/admin/dashboard", { waitUntil: "networkidle2", timeout: 90000 });
        await new Promise((r) => setTimeout(r, 3000));

        /* Buka semua grup accordion sidebar. */
        const opened = await page.evaluate(() => {
            const toggles = [...document.querySelectorAll("#sidebarNav .sidebar-section-toggle")];
            toggles.forEach((t) => t.click());
            return toggles.length;
        });
        await new Promise((r) => setTimeout(r, 900));

        /* Setelah terbuka: berapa ikon yang punya ukuran nyata DAN berapa yang
           berada di luar area terpotong (parent dengan overflow hidden +
           max-height 0 tidak akan punya kotak berukuran). */
        const stat = await page.evaluate(() => {
            const res = { total: 0, rendered: 0, zero: 0, clipped: 0, bi: 0, fa: 0 };
            for (const el of document.querySelectorAll("i")) {
                const r = el.getBoundingClientRect();
                res.total++;
                if (/(^|\s)bi(\s|$)|bi-/.test(String(el.className))) res.bi++;
                if (/fa-/.test(String(el.className))) res.fa++;
                if (r.width < 4 || r.height < 4) { res.zero++; continue; }

                /* Cek apakah elemen ini benar-benar terlihat: ada leluhur dengan
                   max-height 0 atau overflow hidden yang memotongnya. */
                let clipped = false;
                let p = el.parentElement;
                while (p && p !== document.body) {
                    const cs = getComputedStyle(p);
                    const pr = p.getBoundingClientRect();
                    if (cs.maxHeight === "0px" || pr.height < 2) { clipped = true; break; }
                    if ((cs.overflow === "hidden" || cs.overflowY === "hidden") && (r.bottom < pr.top + 1 || r.top > pr.bottom - 1)) { clipped = true; break; }
                    p = p.parentElement;
                }
                if (clipped) res.clipped++; else res.rendered++;
            }
            return res;
        });

        console.log(`\n=== ${theme.toUpperCase()} (semua grup dibuka: ${opened}) ===`);
        console.log(`  total elemen <i>   : ${stat.total}  (bi=${stat.bi}, fa=${stat.fa})`);
        console.log(`  ukuran nol         : ${stat.zero}`);
        console.log(`  terpotong leluhur  : ${stat.clipped}`);
        console.log(`  benar-benar tampil : ${stat.rendered}`);

        /* Screenshot dengan teks transparan untuk menghitung glyph. */
        await page.addStyleTag({
            content: "span:not([class*='badge']), p, h1, h2, h3, h4, h5, h6, small, td, th, label, strong, li { color: transparent !important; text-shadow: none !important; }"
        });
        await new Promise((r) => setTimeout(r, 400));
        await page.screenshot({ path: path.join(__dirname, `icons-open-${theme}.png`), fullPage: true });

        await page.close();
    }

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
