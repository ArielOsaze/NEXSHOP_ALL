/* Apa yang sebenarnya menerima klik pada tombol tema?
 *
 * FAKTA
 *   - Pada satu percobaan, klik kedua (langsung ke <i> di dalam tombol) BERHASIL.
 *   - Pada percobaan lain, page.click("#themeToggle") TIDAK menghasilkan apa pun.
 *   Jadi pertanyaannya: elemen apa yang berada di titik tengah tombol itu?
 *
 * Probe ini melaporkan:
 *   - apakah gerbang akses masih terbuka/menutupi
 *   - elementFromPoint di titik tengah tombol
 *   - daftar semua elemen yang menutupi titik itu (beserta z-index)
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
    "/settings/me": { id: "u1", fullname: "Ariel Admin", email: "admin@nexshop.test", role: "admin" },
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
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 1000 });

    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
        try {
            sessionStorage.setItem("nexshop-admin-token", "mock");
            sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
            sessionStorage.setItem("nexshop_admin_last_activity", String(Date.now()));
            localStorage.setItem("nexshop-admin-theme", "dark");
        } catch { /* ignore */ }
    });
    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 2800));

    const info = await page.evaluate(() => {
        const btn = document.getElementById("themeToggle");
        if (!btn) return { error: "tombol tidak ada" };
        const r = btn.getBoundingClientRect();
        const cx = Math.round(r.left + r.width / 2);
        const cy = Math.round(r.top + r.height / 2);

        const top = document.elementFromPoint(cx, cy);
        /* Semua elemen yang memuat titik itu, terurut dari yang paling atas. */
        const stack = document.elementsFromPoint(cx, cy).map((el) => {
            const cs = getComputedStyle(el);
            return {
                tag: el.tagName,
                id: el.id || "",
                cls: String(el.className || "").slice(0, 40),
                z: cs.zIndex,
                pos: cs.position,
                pe: cs.pointerEvents,
                opacity: cs.opacity
            };
        });

        const gate = document.getElementById("adminGateOverlay");
        return {
            buttonRect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
            clickPoint: { cx, cy },
            elementAtPoint: top ? (top.tagName + (top.id ? "#" + top.id : "") + "." + String(top.className || "").slice(0, 30)) : null,
            isButtonOrChild: top ? (top === btn || btn.contains(top)) : false,
            stack: stack.slice(0, 6),
            gate: gate ? { display: getComputedStyle(gate).display, z: getComputedStyle(gate).zIndex, cls: gate.className } : null,
            btnVisibility: { display: getComputedStyle(btn).display, visibility: getComputedStyle(btn).visibility, opacity: getComputedStyle(btn).opacity }
        };
    });

    /* Coba klik pada koordinat yang sama lewat mouse. */
    const before = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    await page.mouse.click(info.clickPoint.cx, info.clickPoint.cy);
    await new Promise((r) => setTimeout(r, 800));
    const afterMouse = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));

    /* Coba klik langsung ke elemen <i> di dalam tombol. */
    const afterIcon = await page.evaluate(() => {
        const i = document.querySelector("#themeToggle i");
        if (i) i.click();
        return document.documentElement.getAttribute("data-theme");
    });
    await new Promise((r) => setTimeout(r, 500));
    const afterIconSettled = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));

    console.log(JSON.stringify({ info, klik: { before, afterMouse, afterIcon, afterIconSettled } }, null, 2));

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
