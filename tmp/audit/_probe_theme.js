/* Kenapa tombol tema admin tidak bereaksi?
 *
 * FAKTA YANG SUDAH DIKETAHUI
 *   - initThemeToggle() memang dipanggil di DOMContentLoaded (dashboard.js L4415).
 *   - Klik #themeToggle tidak mengubah data-theme, localStorage, maupun aria-pressed.
 *   Jadi pertanyaannya bukan "apakah dipanggil", tapi "kenapa efeknya hilang".
 *
 * DUGAAAN YANG DIUJI
 *   A. Handler tidak pernah terpasang karena baris sebelumnya melempar error.
 *   B. Ada handler klik lain yang menimpa/mengembalikan tema.
 *   C. Ada kode yang memaksa tema setelah klik (mis. loadCurrentUser menulis ulang).
 *   D. Tombol yang diklik bukan elemen yang sama dengan yang didengar handler.
 *
 * Probe ini memantau setiap perubahan atribut data-theme dan setiap panggilan
 * applyTheme, lalu melaporkan SIAPA yang mengubahnya dan KAPAN.
 */
const fs = require("fs");
const path = require("path");
const http = require("http");
const puppeteer = require(path.join(__dirname, "..", "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const chrome = ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"].find(fs.existsSync);
const FRONTEND = path.join(__dirname, "..", "..", "nexshop-frontend");
const PORT = 4703;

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
    const api = http.createServer((req, res) => {
        const p = new URL(req.url, "http://localhost").pathname.replace(/^\/api/, "");
        const hit = Object.keys(MOCK).find((k) => p === k || p.startsWith(k));
        res.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
        res.end(JSON.stringify(hit ? MOCK[hit] : { success: true, data: [] }));
    });
    const statics = http.createServer((req, res) => {
        let f = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
        if (f === "/admin/dashboard") f = "/admin/dashboard.html";
        const full = path.join(FRONTEND, f);
        if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) return res.writeHead(404).end();
        const ext = path.extname(full);
        const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
        const headers = { "Content-Type": types[ext] || "application/octet-stream" };
        if (ext === ".html") headers["Content-Security-Policy"] = CSP;
        res.writeHead(200, headers).end(fs.readFileSync(full));
    });

    await new Promise((r) => api.listen(3000, () => statics.listen(PORT, r)));
    const browser = await puppeteer.launch({ headless: true, executablePath: chrome, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 1000 });

    const events = [];
    page.on("console", (m) => events.push("CONSOLE:" + m.type() + ":" + m.text().slice(0, 150)));
    page.on("pageerror", (e) => events.push("PAGEERROR:" + e.message.slice(0, 150)));

    /* Instrumentasi SEBELUM skrip halaman berjalan: catat setiap perubahan
       data-theme beserta jejak pemanggilnya. */
    await page.evaluateOnNewDocument(() => {
        try {
            sessionStorage.setItem("nexshop-admin-token", "mock");
            sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
            sessionStorage.setItem("nexshop_admin_last_activity", String(Date.now()));
        } catch { /* ignore */ }

        window.__themeLog = [];
        const push = (what, how) => {
            window.__themeLog.push({ what, how, t: Math.round(performance.now()) });
        };

        /* Pantau perubahan atribut data-theme / data-bs-theme. */
        document.addEventListener("DOMContentLoaded", () => {
            const obs = new MutationObserver((muts) => {
                for (const m of muts) {
                    if (m.attributeName === "data-theme" || m.attributeName === "data-bs-theme") {
                        push(m.attributeName + "=" + m.target.getAttribute(m.attributeName), "MutationObserver");
                    }
                }
            });
            obs.observe(document.documentElement, { attributes: true });

            /* Catat setiap klik yang sampai ke dokumen, dan elemen apa targetnya. */
            document.addEventListener("click", (e) => {
                const t = e.target;
                push("click pada " + t.tagName + "." + String(t.className || "").slice(0, 40), "capture");
            }, true);
        });

        /* Bungkus localStorage.setItem untuk tema. */
        const origSet = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) {
            if (k === "nexshop-admin-theme") push("localStorage.setItem(" + k + "," + v + ")", "storage");
            return origSet.apply(this, arguments);
        };
    });

    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 2500));

    const beforeState = await page.evaluate(() => ({
        theme: document.documentElement.getAttribute("data-theme"),
        bsTheme: document.documentElement.getAttribute("data-bs-theme"),
        stored: localStorage.getItem("nexshop-admin-theme"),
        toggleExists: !!document.getElementById("themeToggle"),
        initFnExists: typeof window.initThemeToggle,
        /* Apakah handler benar-benar terpasang? Kita tidak bisa membacanya
           langsung, jadi kita hitung listener lewat getEventListeners bila
           tersedia (hanya di DevTools); kalau tidak, kita uji dengan klik. */
        log: window.__themeLog.slice()
    }));

    /* Klik tombol tema. */
    await page.click("#themeToggle");
    await new Promise((r) => setTimeout(r, 800));

    const afterClick = await page.evaluate(() => ({
        theme: document.documentElement.getAttribute("data-theme"),
        bsTheme: document.documentElement.getAttribute("data-bs-theme"),
        stored: localStorage.getItem("nexshop-admin-theme"),
        aria: document.getElementById("themeToggle")?.getAttribute("aria-pressed"),
        log: window.__themeLog.slice()
    }));

    /* Coba juga klik langsung ke ikon di dalam tombol (target anak). */
    await page.evaluate(() => {
        const i = document.querySelector("#themeToggle i");
        if (i) i.click();
    });
    await new Promise((r) => setTimeout(r, 700));
    const afterIconClick = await page.evaluate(() => ({
        theme: document.documentElement.getAttribute("data-theme"),
        stored: localStorage.getItem("nexshop-admin-theme"),
        log: window.__themeLog.slice()
    }));

    console.log(JSON.stringify({
        beforeState: { ...beforeState, log: beforeState.log },
        afterClick,
        afterIconClick,
        pageEvents: events.slice(0, 12)
    }, null, 2));

    await browser.close();
    api.close(); statics.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
