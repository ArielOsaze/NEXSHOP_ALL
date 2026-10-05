/* Kenapa klik PERTAMA ke tombol tema gagal, tapi klik kedua berhasil?
 *
 * FAKTA
 *   - Setelah toast dipindah ke kanan bawah, elementAtPoint di tombol tema
 *     mengembalikan "I" (ikon di dalam tombol) -> tombol TERJANGKAU.
 *   - Klik saat toast tampil BERHASIL mengubah tema.
 *   - Tapi klik pertama setelah halaman dimuat TIDAK mengubah apa pun.
 *
 * HIPOTESIS
 *   Ada lapisan lain yang masih menutupi tombol selama beberapa saat pertama
 *   setelah muat — kandidat: overlay gerbang akses yang sedang memudar, atau
 *   elemen dengan animasi masuk. Probe ini memantau elementFromPoint pada
 *   titik tombol tema SETIAP 100ms selama 6 detik pertama, lalu melaporkan
 *   elemen apa yang menempati titik itu beserta waktunya.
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
    "/ai/knowledge": { data: [] }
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

    /* Pasang pemantau SEBELUM halaman penuh dimuat. */
    await page.evaluateOnNewDocument(() => {
        window.__probe = [];
        document.addEventListener("DOMContentLoaded", () => {
            let n = 0;
            const id = setInterval(() => {
                n += 1;
                const btn = document.getElementById("themeToggle");
                if (!btn) { window.__probe.push({ t: n * 100, what: "tombol-belum-ada" }); if (n > 60) clearInterval(id); return; }
                const r = btn.getBoundingClientRect();
                const cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2);
                const top = document.elementFromPoint(cx, cy);
                const desc = top ? (top.tagName + (top.id ? "#" + top.id : "") + "." + String(top.className || "").slice(0, 26)) : "null";
                const reachable = top ? (top === btn || btn.contains(top)) : false;
                const prev = window.__probe[window.__probe.length - 1];
                /* Catat hanya kalau berubah, supaya ringkas. */
                if (!prev || prev.what !== desc) window.__probe.push({ t: n * 100, what: desc, reachable });
                if (n > 60) clearInterval(id);
            }, 100);
        });
    });

    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 5000));

    const probe = await page.evaluate(() => window.__probe);

    /* Coba klik sekarang (setelah 5 detik) dan catat hasilnya. */
    const before = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    await page.click("#themeToggle");
    await new Promise((r) => setTimeout(r, 700));
    const after = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));

    console.log(JSON.stringify({
        jejak_elementDiTitikTombol: probe,
        klikSetelah5Detik: { before, after, berhasil: before !== after }
    }, null, 2));

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
