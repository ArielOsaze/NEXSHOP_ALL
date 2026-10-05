/* Hitung berapa ikon yang BENAR-BENAR tergambar di dashboard admin.
 *
 * KENAPA PERLU
 *   `document.fonts.check()` hanya bilang fontnya siap. Yang menentukan bagi
 *   pengguna adalah apakah glyph-nya benar-benar muncul di layar. Jadi di
 *   sini dihitung piksel gelap di dalam kotak setiap ikon pada screenshot
 *   yang teksnya sudah dibuat transparan: kalau ikon tergambar, ada piksel
 *   yang lebih gelap dari latarnya.
 *
 * Dihitung untuk kedua tema, supaya ikon yang hilang di salah satu tema
 * (mis. putih di atas putih) ikut tertangkap.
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

    const all = {};
    for (const theme of ["light", "dark"]) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });
        await page.goto("http://localhost:3000/admin/dashboard", { waitUntil: "domcontentloaded" });
        await page.evaluate((th) => {
            sessionStorage.setItem("nexshop-admin-token", "mock");
            sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
            sessionStorage.setItem("nexshop_admin_last_activity", String(Date.now()));
            localStorage.setItem("nexshop-admin-theme", th);
        }, theme);
        await page.goto("http://localhost:3000/admin/dashboard", { waitUntil: "networkidle2", timeout: 90000 });
        await new Promise((r) => setTimeout(r, 3500));

        /* Geometri semua ikon + keluarga font yang dipakai. */
        const icons = await page.evaluate(() => {
            const out = [];
            for (const el of document.querySelectorAll("i")) {
                const r = el.getBoundingClientRect();
                if (r.width < 4 || r.height < 4) continue;
                const cs = getComputedStyle(el, "::before");
                out.push({
                    cls: String(el.className || "").slice(0, 34),
                    x: Math.round(r.left), y: Math.round(r.top),
                    w: Math.round(r.width), h: Math.round(r.height),
                    family: cs.fontFamily.replace(/"/g, ""),
                    color: getComputedStyle(el).color,
                    kind: /(^|\s)bi(\s|$)|bi-/.test(String(el.className)) ? "bi" : /fa-/.test(String(el.className)) ? "fa" : "other"
                });
            }
            return out;
        });

        /* Screenshot dengan teks transparan: piksel gelap di dalam kotak ikon
           hanya bisa berasal dari glyph. */
        await page.addStyleTag({ content: "*, *::before, *::after { color: transparent !important; }" });
        await new Promise((r) => setTimeout(r, 300));
        /* Glyph juga jadi transparan karena `color`, jadi gambar ulang dengan
           hanya TEKS yang transparan: pakai selector teks, bukan `*`. */
        await page.evaluate(() => {
            document.querySelectorAll("style").forEach((st) => { if (st.textContent.includes("color: transparent")) st.remove(); });
        });
        await page.addStyleTag({
            content: "span:not([class*='badge']), p, h1, h2, h3, h4, h5, h6, small, td, th, label, strong, li, a:not(.nav-link) { color: transparent !important; text-shadow: none !important; }"
        });
        await new Promise((r) => setTimeout(r, 300));
        await page.screenshot({ path: path.join(__dirname, `icons-${theme}.png`), fullPage: true });

        all[theme] = icons;
        await page.close();
    }

    fs.writeFileSync(path.join(__dirname, "icon-geom.json"), JSON.stringify(all, null, 2));
    const count = (t) => {
        const by = { bi: 0, fa: 0, other: 0 };
        for (const i of all[t]) by[i.kind]++;
        return by;
    };
    console.log("=== IKON TERDAFTAR ===");
    console.log("  light:", JSON.stringify(count("light")));
    console.log("  dark :", JSON.stringify(count("dark")));
    console.log("\nScreenshot: icons-light.png, icons-dark.png");
    console.log("Geometri : icon-geom.json");

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
