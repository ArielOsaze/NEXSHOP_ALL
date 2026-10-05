/* Uji tiga klaim visual: ikon tidak termuat, grup nav tanpa anak, kartu kosong.
 *
 * KLAIM
 *   1. "Tombol kotak kosong tanpa ikon di topbar" -> mungkin font ikon gagal
 *      dimuat (Font Awesome / Bootstrap Icons dari CDN). Kalau font gagal,
 *      tombolnya benar-benar kosong, dan itu bug nyata di produksi juga.
 *   2. "Grup sidebar tanpa anak" -> header grup yang tidak punya item
 *      terlihat seperti menu rusak.
 *   3. "Kartu aktivitas hampir seluruhnya kosong" -> cek tinggi vs isi.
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
    "/settings/me": { id: "u1", fullname: "Ariel Admin", email: "a@b.test", role: "admin" },
    "/settings/security-pin": { configured: true },
    "/notifications": { notifications: [], unread: 0 },
    "/admin/stats/system-health": { status: "online", memory: { heap_used_mb: 42 }, node_version: "v20.11.0", uptime_seconds: 7200, database: { latency_ms: 12 } },
    "/admin/stats/overview": { total_revenue: 1000, total_orders: 2, total_users: 3, revenue_series: [] },
    "/products": [{ id: "p1", name: "Produk Uji", price: 25000, stock: 1, category: "Akun", active: true }],
    "/orders": []
};

(async () => {
    const server = http.createServer((req, res) => {
        const url = new URL(req.url, "http://localhost");
        if (url.pathname.startsWith("/api/")) {
            const p = url.pathname.replace(/^\/api/, "");
            const hit = Object.keys(MOCK).find((k) => p === k || p.startsWith(k));
            res.writeHead(200, { "Content-Type": "application/json" });
            return res.end(JSON.stringify(hit ? MOCK[hit] : { success: true, data: [], items: [] }));
        }
        let f = decodeURIComponent(url.pathname);
        if (f === "/admin/dashboard") f = "/admin/dashboard.html";
        const full = path.join(FRONTEND, f);
        if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) return res.writeHead(404).end();
        const ext = path.extname(full);
        const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf" };
        const headers = { "Content-Type": types[ext] || "application/octet-stream" };
        if (ext === ".html") headers["Content-Security-Policy"] = CSP;
        res.writeHead(200, headers).end(fs.readFileSync(full));
    });
    await new Promise((r) => server.listen(PORT, r));

    const browser = await puppeteer.launch({ headless: true, executablePath: chrome, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    /* Catat setiap permintaan font yang GAGAL, supaya bisa dibedakan
       "font tidak dipanggil" dari "font dipanggil tapi gagal". */
    const failedFonts = [];

    const page = await browser.newPage();
    page.on("requestfailed", (r) => {
        const u = r.url();
        if (/font|awesome|bootstrap-icons|\.woff/i.test(u)) failedFonts.push({ url: u.slice(0, 110), err: r.failure()?.errorText });
    });
    page.on("response", (r) => {
        const u = r.url();
        if (/\.(woff2?|ttf)(\?|$)/i.test(u) && r.status() >= 400) failedFonts.push({ url: u.slice(0, 110), err: "HTTP " + r.status() });
    });

    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
        try {
            sessionStorage.setItem("nexshop-admin-token", "mock");
            sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
            sessionStorage.setItem("nexshop_admin_last_activity", String(Date.now()));
        } catch { /* ignore */ }
    });
    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 2500));

    const out = await page.evaluate(() => {
        /* Apakah font ikon benar-benar siap? */
        const fontReady = {
            fontAwesome: document.fonts.check('900 16px "Font Awesome 6 Free"'),
            fontAwesomeBrands: document.fonts.check('400 16px "Font Awesome 6 Brands"'),
            bootstrapIcons: document.fonts.check('16px "bootstrap-icons"')
        };

        /* Ukur setiap <i> di topbar: lebar glyph yang benar-benar tergambar.
           Kalau font gagal, ::before tidak punya glyph dan lebarnya 0. */
        const iconProbe = [];
        for (const i of document.querySelectorAll(".admin-topbar i")) {
            const cs = getComputedStyle(i, "::before");
            const r = i.getBoundingClientRect();
            iconProbe.push({
                cls: String(i.className || "").slice(0, 40),
                w: Math.round(r.width * 10) / 10,
                h: Math.round(r.height * 10) / 10,
                font: cs.fontFamily.slice(0, 34),
                content: cs.content,
                glyphW: cs.width
            });
        }

        /* Grup nav sidebar: berapa anak yang benar-benar terlihat. */
        const navGroups = [];
        for (const wrap of document.querySelectorAll("#sidebarNav .nav-group, #sidebarNav > div, #sidebarNav .nav-section")) {
            const head = wrap.querySelector(":scope > .nav-group-title, :scope > h6, :scope > .nav-title, :scope > button");
            const kids = [...wrap.querySelectorAll(".nav-link")].filter((k) => k.getBoundingClientRect().height > 0);
            if (!head) continue;
            navGroups.push({
                title: (head.textContent || "").trim().slice(0, 30),
                visibleLinks: kids.length,
                headH: Math.round(head.getBoundingClientRect().height)
            });
        }

        /* Kartu aktivitas: tinggi kartu vs tinggi isi sebenarnya. */
        const actCard = [...document.querySelectorAll(".card")].find((c) => /Aktivitas Terbaru/i.test(c.textContent || ""));
        let activity = null;
        if (actCard) {
            const body = actCard.querySelector(".card-body");
            const kids = body ? [...body.children] : [];
            const contentH = kids.reduce((s, k) => s + k.getBoundingClientRect().height, 0);
            activity = {
                cardH: Math.round(actCard.getBoundingClientRect().height),
                bodyH: body ? Math.round(body.getBoundingClientRect().height) : null,
                contentH: Math.round(contentH),
                fillRatio: body ? Math.round((contentH / body.getBoundingClientRect().height) * 100) : null
            };
        }

        /* Kartu AI: rasio isi terhadap tinggi (dipaksa sama oleh h-100). */
        const aiCard = [...document.querySelectorAll(".card")].find((c) => /AI Sales Growth Advisor/i.test(c.textContent || ""));
        let ai = null;
        if (aiCard) {
            const body = aiCard.querySelector(".card-body");
            const kids = body ? [...body.children] : [];
            const contentH = kids.reduce((s, k) => s + k.getBoundingClientRect().height, 0);
            ai = {
                cardH: Math.round(aiCard.getBoundingClientRect().height),
                contentH: Math.round(contentH),
                fillRatio: body ? Math.round((contentH / body.getBoundingClientRect().height) * 100) : null
            };
        }

        return { fontReady, iconProbe, navGroups, activity, ai };
    });

    out.failedFontRequests = failedFonts;
    console.log(JSON.stringify(out, null, 2));
    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
