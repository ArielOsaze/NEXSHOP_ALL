/* Apakah glyph Bootstrap Icons benar-benar tergambar?
 *
 * KENAPA PROBE SEBELUMNYA TIDAK CUKUP
 *   `document.fonts.check('16px "bootstrap-icons"')` dan pengukuran lebar <i>
 *   memberi 12.45px — tapi angka itu TIDAK membuktikan glyph-nya tergambar.
 *   Kalau font gagal, teks memakai font cadangan dan lebar tetap ada.
 *
 * CARA YANG BENAR
 *   Gambar glyph-nya ke <canvas> dan hitung piksel yang tidak tembus
 *   pandang. Kalau font gagal, glyphnya jadi tofu/kotak kosong atau tidak
 *   tergambar sama sekali. Sekaligus dibandingkan dengan Font Awesome yang
 *   kita tahu bekerja, sebagai kontrol.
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
        headless: true, executablePath: chrome, protocolTimeout: 180000,
        args: ["--no-sandbox", "--disable-dev-shm-usage"]
    });
    const page = await browser.newPage();

    const fontNet = [];
    page.on("response", async (r) => {
        const u = r.url();
        if (/\.woff2?(\?|$)/i.test(u)) fontNet.push({ url: u.split("/").slice(-1)[0].slice(0, 54), status: r.status() });
    });
    page.on("requestfailed", (r) => {
        const u = r.url();
        if (/\.woff2?(\?|$)/i.test(u)) fontNet.push({ url: u.split("/").slice(-1)[0].slice(0, 54), status: "FAILED " + (r.failure()?.errorText || "") });
    });

    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto("http://localhost:3000/admin/dashboard", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
        sessionStorage.setItem("nexshop-admin-token", "mock");
        sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
        sessionStorage.setItem("nexshop_admin_last_activity", String(Date.now()));
    });
    await page.goto("http://localhost:3000/admin/dashboard", { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 3000));

    /* Di halaman yang SAMA, gambar glyph dari beberapa font ke canvas. */
    const canvas = await page.evaluate(() => {
        const draw = (codepoint, family) => {
            const c = document.createElement("canvas");
            c.width = 48; c.height = 48;
            const x = c.getContext("2d");
            x.fillStyle = "#fff";
            x.fillRect(0, 0, 48, 48);
            x.fillStyle = "#000";
            x.font = `32px ${family}`;
            x.textBaseline = "middle";
            x.fillText(codepoint, 6, 26);
            const d = x.getImageData(0, 0, 48, 48).data;
            let dark = 0;
            for (let i = 0; i < d.length; i += 4) if (d[i] < 128) dark++;
            return dark;
        };
        /* Glyph bootstrap-icons yang dipakai di topbar:
           bell = f18e? Ambil dari CSS supaya tidak menebak. */
        const pick = (cls) => {
            const el = document.createElement("i");
            el.className = cls;
            document.body.appendChild(el);
            const content = getComputedStyle(el, "::before").content.replace(/^"|"$/g, "");
            el.remove();
            return content;
        };
        const bell = pick("bi bi-bell");
        const search = pick("bi bi-search");
        const moon = pick("fa-solid fa-moon");
        return {
            bellCodepoint: bell,
            searchCodepoint: search,
            moonCodepoint: moon,
            bellPixels: draw(bell, '"bootstrap-icons"'),
            searchPixels: draw(search, '"bootstrap-icons"'),
            moonPixels: draw(moon, '"Font Awesome 6 Free"'),
            moonPixelsFallback: draw(moon, "sans-serif"),
            bellFallbackPixels: draw(bell, "sans-serif"),
            biLoaded: document.fonts.check('16px "bootstrap-icons"'),
            faLoaded: document.fonts.check('900 16px "Font Awesome 6 Free"'),
            biCodepointIsPrivateUse: bell.codePointAt(0) >= 0xe000
        };
    });

    console.log("=== JARINGAN FONT ===");
    for (const f of fontNet) console.log("  ", JSON.stringify(f));

    console.log("\n=== GLYPH DIGAMBAR KE CANVAS (piksel gelap; 0 = tidak tergambar) ===");
    console.log(`  bootstrap-icons bi-bell  (U+${canvas.bellCodepoint.codePointAt(0).toString(16).toUpperCase()}) -> ${canvas.bellPixels} piksel`);
    console.log(`  bootstrap-icons bi-search(U+${canvas.searchCodepoint.codePointAt(0).toString(16).toUpperCase()}) -> ${canvas.searchPixels} piksel`);
    console.log(`  FontAwesome fa-moon      (U+${canvas.moonCodepoint.codePointAt(0).toString(16).toUpperCase()}) -> ${canvas.moonPixels} piksel   <-- kontrol`);
    console.log(`  sans-serif (kode yang sama, tanpa font ikon)          -> ${canvas.bellFallbackPixels} piksel`);
    console.log(`  sans-serif (kode fa-moon)                             -> ${canvas.moonPixelsFallback} piksel`);

    console.log("\n=== STATUS FONT ===");
    console.log("  bootstrap-icons siap :", canvas.biLoaded);
    console.log("  FontAwesome siap     :", canvas.faLoaded);
    console.log("  kode BI di Private Use Area:", canvas.biCodepointIsPrivateUse);

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
