/* Apakah pilihan tema admin bertahan setelah reload?
 *
 * KENAPA PROBE INI DIPISAH
 *   Percobaan sebelumnya memakai page.evaluateOnNewDocument untuk menyemai
 *   localStorage. Fungsi itu berjalan pada SETIAP dokumen baru — termasuk
 *   reload. Jadi setelah reload, nilai awalnya ditulis ulang dan hasilnya
 *   selalu kembali ke tema semula. Itu bug harness, bukan bug aplikasi, dan
 *   sudah dua kali menyesatkan.
 *
 *   Probe ini menyemai SEKALI SAJA (sebelum navigasi pertama), lalu membiarkan
 *   aplikasi mengelola penyimpanannya sendiri. Setelah itu setiap perubahan
 *   localStorage dicatat, supaya kalau tema kembali berubah kita tahu SIAPA
 *   yang mengubahnya dan KAPAN.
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

    /* Catat setiap penulisan localStorage tema, beserta jejak waktu, supaya
       terlihat kalau ada kode yang mengembalikannya. */
    await page.evaluateOnNewDocument(() => {
        window.__themeWrites = [];
        const orig = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) {
            if (k === "nexshop-admin-theme") {
                window.__themeWrites.push({ v, t: Math.round(performance.now()), stack: (new Error().stack || "").split("\n").slice(1, 4).join(" | ").slice(0, 220) });
            }
            return orig.apply(this, arguments);
        };
    });

    /* Navigasi pertama: SEMAI SEKALI, lewat halaman kosong, bukan lewat
       evaluateOnNewDocument yang akan terulang di setiap reload. */
    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
        try {
            sessionStorage.setItem("nexshop-admin-token", "mock-token-local-audit");
            sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
            sessionStorage.setItem("nexshop_admin_last_activity", String(Date.now()));
            localStorage.setItem("nexshop-admin-theme", "dark");
        } catch { /* ignore */ }
    });

    /* Muat ulang penuh supaya aplikasi memulai dari keadaan tersemai. */
    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 2800));

    const read = () => page.evaluate(() => ({
        theme: document.documentElement.getAttribute("data-theme"),
        bs: document.documentElement.getAttribute("data-bs-theme"),
        stored: localStorage.getItem("nexshop-admin-theme"),
        aria: document.getElementById("themeToggle")?.getAttribute("aria-pressed"),
        bg: getComputedStyle(document.body).backgroundColor,
        writes: window.__themeWrites.slice()
    }));

    const step1_awal = await read();

    await page.click("#themeToggle");
    await new Promise((r) => setTimeout(r, 800));
    const step2_setelahKlik = await read();

    /* RELOAD: tidak ada penyemaian ulang di sini. */
    await page.reload({ waitUntil: "networkidle2" });
    await new Promise((r) => setTimeout(r, 2600));
    const step3_setelahReload = await read();

    /* Buka tab kedua dengan profil yang sama: pilihan harus ikut. */
    const page2 = await browser.newPage();
    await page2.setViewport({ width: 1440, height: 1000 });
    await page2.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "networkidle2" });
    await new Promise((r) => setTimeout(r, 2600));
    const step4_tabBaru = await page2.evaluate(() => ({
        theme: document.documentElement.getAttribute("data-theme"),
        stored: localStorage.getItem("nexshop-admin-theme"),
        bg: getComputedStyle(document.body).backgroundColor
    }));

    console.log(JSON.stringify({
        step1_awal,
        step2_setelahKlik,
        step3_setelahReload,
        step4_tabBaru,
        veredict: {
            berubah_saat_diklik: step2_setelahKlik.theme !== step1_awal.theme,
            bertahan_setelah_reload: step3_setelahReload.theme === step2_setelahKlik.theme,
            bertahan_di_tab_baru: step4_tabBaru.theme === step2_setelahKlik.theme
        }
    }, null, 2));

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
