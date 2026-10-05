/* Apakah ikon Bootstrap Icons akhirnya muncul kalau ditunggu cukup lama?
 *
 * PERTANYAAN YANG HARUS DIJAWAB
 *   Tombol notifikasi terlihat KOSONG di screenshot, sementara tombol tema
 *   (Font Awesome) terlihat jelas. Dua kemungkinan yang sangat berbeda:
 *
 *     A. Artefak harness -> font BI baru selesai diunduh setelah screenshot
 *        diambil. Kalau begitu tidak ada bug, hanya harness kurang sabar.
 *     B. Bug nyata -> font BI tidak pernah selesai. Kalau begitu tombolnya
 *        memang kosong bagi pengguna, dan itu harus diperbaiki.
 *
 *   Bedanya penting: A tidak perlu dikerjakan, B harus.
 *
 * CARA MENGUJI
 *   Tunggu sampai 40 detik sambil memantau `document.fonts.check()` untuk
 *   kedua keluarga font, lalu potret tombol notifikasi di beberapa titik
 *   waktu untuk melihat apakah ikonnya benar-benar muncul.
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
    const page = await browser.newPage();

    /* Catat kapan setiap permintaan font selesai, relatif ke navigasi. */
    const t0 = Date.now();
    const fontEvents = [];
    page.on("response", (r) => {
        const u = r.url();
        if (/\.woff2?(\?|$)/i.test(u)) {
            const name = /bootstrap-icons/.test(u) ? "bootstrap-icons.woff2" : /fa-solid/.test(u) ? "fa-solid-900.woff2" : u.split("/").pop().split("?")[0];
            fontEvents.push({ name, status: r.status(), atMs: Date.now() - t0 });
        }
    });
    page.on("requestfailed", (r) => {
        const u = r.url();
        if (/\.woff2?(\?|$)/i.test(u)) fontEvents.push({ name: u.split("/").pop().split("?")[0], status: "FAILED " + (r.failure()?.errorText || ""), atMs: Date.now() - t0 });
    });

    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto("http://localhost:3000/admin/dashboard", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
        sessionStorage.setItem("nexshop-admin-token", "mock");
        sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
        sessionStorage.setItem("nexshop_admin_last_activity", String(Date.now()));
    });
    await page.goto("http://localhost:3000/admin/dashboard", { waitUntil: "networkidle2", timeout: 90000 });

    /* Pantau sampai 40 detik. Screenshot tombol bell di beberapa titik. */
    const samples = [];
    for (let i = 1; i <= 8; i++) {
        await new Promise((r) => setTimeout(r, 5000));
        const s = await page.evaluate(() => ({
            bi: document.fonts.check('16px "bootstrap-icons"'),
            fa: document.fonts.check('900 16px "Font Awesome 6 Free"')
        }));
        samples.push({ sec: i * 5, ...s });

        /* Potret hanya tombol bell + tombol tema untuk dilihat nanti. */
        const bell = await page.$("#notifBell");
        if (bell) await bell.screenshot({ path: path.join(__dirname, `glyph-bell-${i * 5}s.png`) });

        if (s.bi && s.fa) break;
    }

    console.log("=== SELESAINYA UNDUHAN FONT (relatif ke navigasi) ===");
    for (const f of fontEvents) console.log(`  ${String(f.atMs).padStart(7)} ms  ${String(f.status).padEnd(8)} ${f.name}`);

    console.log("\n=== KESIAPAN FONT SEIRING WAKTU ===");
    for (const s of samples) console.log(`  ${String(s.sec).padStart(3)}s  bootstrap-icons=${s.bi}  font-awesome=${s.fa}`);

    /* Piksel gelap di dalam tombol bell pada screenshot terakhir. */
    console.log("\nScreenshot tombol: glyph-bell-*.png");

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
