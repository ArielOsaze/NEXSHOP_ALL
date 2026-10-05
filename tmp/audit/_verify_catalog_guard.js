/* Buktikan penjaga `data.current` benar-benar bekerja, bukan sekadar tidak diuji.
 *
 * KENAPA PERLU
 *   Setelah menambahkan penjaga, error-nya hilang - tapi bisa jadi hanya
 *   karena mock sekarang mengirim bentuk yang benar. Supaya terbukti,
 *   jawabannya dibuat CACAT dengan sengaja:
 *
 *     A. tanpa `current` sama sekali
 *     B. `current` ada tapi fieldnya hilang
 *     C. jawaban bukan JSON (HTML dari proxy)
 *
 *   Yang diharapkan di ketiga kasus: TIDAK ada error yang lolos, panel
 *   katalog tetap bisa dipakai (dropdown kategori/operator terisi atau
 *   memberi pesan "sync dulu"), dan tidak ada toast error yang membingungkan.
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

const BASE = {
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

const KASUS = {
    "A. tanpa current": { jenis: "json", body: { sync: null, categories: {} } },
    "B. current tanpa field": { jenis: "json", body: { current: {}, sync: null, categories: { "Games": { total: 3, active: 3 } } } },
    "C. jawaban bukan JSON": { jenis: "html", body: "<html><body>502 Bad Gateway</body></html>" }
};

(async () => {
    let kasusAktif = "A. tanpa current";

    const server = http.createServer((req, res) => {
        const u = new URL(req.url, "http://localhost");
        if (u.pathname.startsWith("/api/")) {
            const p = u.pathname.replace(/^\/api/, "");
            if (p.startsWith("/topup/admin/catalog-summary")) {
                const k = KASUS[kasusAktif];
                if (k.jenis === "html") {
                    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
                    return res.end(k.body);
                }
                res.writeHead(200, { "Content-Type": "application/json" });
                return res.end(JSON.stringify(k.body));
            }
            const hit = Object.keys(BASE).find((k) => p === k || p.startsWith(k));
            res.writeHead(200, { "Content-Type": "application/json" });
            return res.end(JSON.stringify(hit ? BASE[hit] : { success: true, data: [], items: [] }));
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
        if (m.type() === "error" && /TypeError|undefined|Cannot read/i.test(x)) errs.push("CONSOLE " + x.slice(0, 130));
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

    for (const nama of Object.keys(KASUS)) {
        kasusAktif = nama;
        errs.length = 0;

        /* Muat ulang ringkasan katalog + masuk view topup. */
        await page.evaluate(async () => {
            if (typeof loadCatalogSummary === "function") await loadCatalogSummary();
        });
        await new Promise((r) => setTimeout(r, 1200));
        await page.evaluate(() => {
            const l = document.querySelector('#sidebarNav .nav-link[data-view="topup"]');
            if (l) l.click(); else if (typeof switchView === "function") switchView("topup");
        });
        await new Promise((r) => setTimeout(r, 2500));

        const out = await page.evaluate(() => {
            const g = (id) => document.getElementById(id)?.textContent?.trim() || null;
            const sel = (id) => {
                const s = document.getElementById(id);
                return s ? { opsi: s.options.length, teks: s.options[0]?.textContent?.trim().slice(0, 44) || "" } : null;
            };
            return {
                statTotal: g("statCatTotal"),
                statActive: g("statCatActive"),
                kategori: sel("catalogCategorySelect"),
                operator: sel("catalogOperatorSelect")
            };
        });

        console.log(`\n════════ ${nama} ════════`);
        console.log("  statCatTotal  :", JSON.stringify(out.statTotal));
        console.log("  statCatActive :", JSON.stringify(out.statActive));
        console.log("  dropdown kategori:", JSON.stringify(out.kategori));
        console.log("  dropdown operator:", JSON.stringify(out.operator));
        console.log("  error         :", errs.length ? errs.join(" | ") : "tidak ada");
        console.log("  ->", errs.length === 0 ? "TIDAK ADA error yang lolos (benar)" : "MASIH ADA error (perlu diperiksa)");
    }

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
