/* Uji toggle tema pada beberapa titik waktu.
 *
 * FAKTA
 *   - Probe pada 5 detik: klik BERHASIL (dark -> light).
 *   - Harness pada 3 detik: klik GAGAL (tetap dark, tidak ada penulisan localStorage).
 *
 * Jadi ada sesuatu yang bergantung waktu. Probe ini mengklik pada 1s, 2s, 3s,
 * 5s, dan 8s setelah muat, dan mencatat: apakah tema berubah, apakah
 * localStorage tertulis, dan elemen apa yang ada di titik tombol saat itu.
 * Itu memisahkan "handler belum terpasang" dari "tombol tertutup".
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
    "/notifications": { notifications: [], unread: 0 }
};

(async () => {
    const server = http.createServer((req, res) => {
        const url = new URL(req.url, "http://localhost");
        if (url.pathname.startsWith("/api/")) {
            const p = url.pathname.replace(/^\/api/, "");
            const hit = Object.keys(MOCK).find((k) => p === k || p.startsWith(k));
            res.writeHead(200, { "Content-Type": "application/json" });
            return res.end(JSON.stringify(hit ? MOCK[hit] : { success: true, data: [] }));
        }
        let f = decodeURIComponent(url.pathname);
        if (f === "/admin/dashboard") f = "/admin/dashboard.html";
        const full = path.join(FRONTEND, f);
        if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) return res.writeHead(404).end();
        const ext = path.extname(full);
        const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
        const headers = { "Content-Type": types[ext] || "application/octet-stream" };
        if (ext === ".html") headers["Content-Security-Policy"] = CSP;
        res.writeHead(200, headers).end(fs.readFileSync(full));
    });
    await new Promise((r) => server.listen(PORT, r));

    const browser = await puppeteer.launch({ headless: true, executablePath: chrome, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
    const results = [];

    for (const delayMs of [1000, 2000, 3000, 5000, 8000]) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });
        const errs = [];
        page.on("pageerror", (e) => errs.push(e.message.slice(0, 110)));

        await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "domcontentloaded" });
        await page.evaluate(() => {
            try {
                sessionStorage.setItem("nexshop-admin-token", "mock");
                sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
                sessionStorage.setItem("nexshop_admin_last_activity", String(Date.now()));
                localStorage.setItem("nexshop-admin-theme", "dark");
            } catch { /* ignore */ }
        });
        await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "domcontentloaded" });

        /* Tunggu sesuai jadwal, lalu periksa & klik. */
        await new Promise((r) => setTimeout(r, delayMs));

        const before = await page.evaluate(() => {
            const btn = document.getElementById("themeToggle");
            if (!btn) return { theme: null, btnAda: false };
            const r = btn.getBoundingClientRect();
            const cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2);
            const top = document.elementFromPoint(cx, cy);
            return {
                theme: document.documentElement.getAttribute("data-theme"),
                btnAda: true,
                elementAtPoint: top ? top.tagName + (top.id ? "#" + top.id : "") : null,
                reachable: top ? (top === btn || btn.contains(top)) : false,
                gateOpen: !!document.getElementById("adminGateOverlay")?.classList.contains("is-open")
            };
        });

        await page.click("#themeToggle").catch((e) => errs.push("klik-gagal: " + e.message.slice(0, 60)));
        await new Promise((r) => setTimeout(r, 700));

        const after = await page.evaluate(() => ({
            theme: document.documentElement.getAttribute("data-theme"),
            stored: localStorage.getItem("nexshop-admin-theme")
        }));

        results.push({ delayMs, before, after, berubah: before.theme !== after.theme, errors: [...new Set(errs)].slice(0, 2) });
        await page.close();
    }

    console.log(JSON.stringify(results, null, 2));
    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
