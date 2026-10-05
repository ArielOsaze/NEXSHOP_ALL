/* Pembeda: kenapa font BI gagal DI DASHBOARD padahal berhasil di halaman minimal?
 *
 * FAKTA YANG SUDAH TERBUKTI
 *   - Halaman minimal + CSS bootstrap-icons  -> font BI selesai (130 KB, 99 ms)
 *   - Dashboard admin                        -> permintaan font BI TIDAK pernah
 *     selesai, 40 detik pun tidak; Font Awesome di halaman yang sama selesai
 *     dalam 0,75 detik
 *   - Tombol bell (ikon BI) terukur: hanya latar + tepi, NOL piksel glyph
 *   - Tombol tema (ikon FA) terukur: 52 piksel glyph berwarna
 *
 * YANG DIBEDAKAN DI SINI
 *   1. Apakah ada service worker yang mencegat permintaan font?
 *   2. fetch() dari DALAM halaman dashboard: berhasil atau menggantung?
 *      Kalau fetch berhasil tapi font tidak selesai -> masalah pemuatan font,
 *      bukan jaringan.
 *   3. Berapa elemen yang HANYA berisi ikon BI, dan berapa yang benar-benar
 *      tergambar (dihitung dari piksel gelap di dalam kotaknya)?
 */
const fs = require("fs");
const path = require("path");
const http = require("http");
const puppeteer = require(path.join(__dirname, "..", "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const chrome = ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"].find(fs.existsSync);
const FRONTEND = path.join(__dirname, "..", "..", "nexshop-frontend");
const BI_FONT = "https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/fonts/bootstrap-icons.woff2";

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
    page.on("console", (m) => console.log(`  [console:${m.type()}] ${m.text().slice(0, 240)}`));
    page.on("pageerror", (e) => console.log(`  [pageerror] ${String(e).slice(0, 200)}`));
    page.on("requestfailed", (r) => {
        const u = r.url();
        if (/woff|css|font/i.test(u)) console.log(`  [requestfailed] ${u.slice(0, 100)} -> ${r.failure()?.errorText}`);
    });
    page.on("response", (r) => {
        const u = r.url();
        if (/woff2?/i.test(u)) console.log(`  [font response] ${r.status()} ${u.slice(0, 100)}`);
    });
    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto("http://localhost:3000/admin/dashboard", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
        sessionStorage.setItem("nexshop-admin-token", "mock");
        sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
        sessionStorage.setItem("nexshop_admin_last_activity", String(Date.now()));
    });
    await page.goto("http://localhost:3000/admin/dashboard", { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 4000));

    const out = await page.evaluate(async (BI_FONT) => {
        const res = {};

        /* 1. Service worker? */
        res.serviceWorker = {
            controller: !!navigator.serviceWorker?.controller,
            registrations: navigator.serviceWorker ? (await navigator.serviceWorker.getRegistrations()).map((r) => r.scope) : []
        };

        /* 2. fetch dari dalam halaman dashboard, dengan batas waktu. */
        const t = Date.now();
        try {
            res.fetch = await Promise.race([
                fetch(BI_FONT).then(async (r) => ({ status: r.status, bytes: (await r.arrayBuffer()).byteLength, ms: Date.now() - t })),
                new Promise((r) => setTimeout(() => r({ error: "TIMEOUT 10s" }), 10000))
            ]);
        } catch (e) { res.fetch = { error: String(e).slice(0, 120) }; }

        /* Setelah fetch, apakah fontnya jadi siap? */
        try {
            res.afterFetchCheck = await Promise.race([
                document.fonts.load('16px "bootstrap-icons"').then(() => document.fonts.check('16px "bootstrap-icons"')),
                new Promise((r) => setTimeout(() => r("TIMEOUT"), 8000))
            ]);
        } catch (e) { res.afterFetchCheck = "ERR " + e.message; }

        /* 3. Status semua FontFace yang cocok. */
        res.faces = [];
        for (const f of document.fonts) {
            if (/icon|awesome/i.test(f.family)) res.faces.push({ family: f.family, status: f.status });
        }

        /* 4. Elemen yang HANYA berisi ikon: ukur glyph dari piksel? Tidak bisa
              dari JS. Sebagai gantinya laporkan geometri + font-family yang
              benar-benar dipakai, supaya bisa dibandingkan dengan screenshot. */
        const iconOnly = [];
        for (const el of document.querySelectorAll("i")) {
            const r = el.getBoundingClientRect();
            if (r.width < 4 || r.height < 4) continue;
            const cs = getComputedStyle(el, "::before");
            iconOnly.push({
                cls: String(el.className || "").slice(0, 30),
                w: Math.round(r.width * 10) / 10,
                h: Math.round(r.height * 10) / 10,
                x: Math.round(r.left), y: Math.round(r.top),
                family: cs.fontFamily.replace(/"/g, "").slice(0, 30),
                isBI: /(^|\s)bi(\s|$)|bi-/.test(String(el.className)),
                isFA: /fa-/.test(String(el.className))
            });
        }
        res.iconCount = { total: iconOnly.length, bi: iconOnly.filter((i) => i.isBI).length, fa: iconOnly.filter((i) => i.isFA).length };
        res.iconSample = iconOnly.slice(0, 10);

        return res;
    }, BI_FONT);

    console.log("=== SERVICE WORKER ===");
    console.log("  ", JSON.stringify(out.serviceWorker));

    console.log("\n=== fetch() DARI DALAM HALAMAN DASHBOARD ===");
    console.log("  ", JSON.stringify(out.fetch));
    console.log("  font siap setelah fetch:", out.afterFetchCheck);

    console.log("\n=== STATUS FontFace ===");
    for (const f of out.faces) console.log(`  ${String(f.family).padEnd(26)} ${f.status}`);

    console.log("\n=== IKON DI HALAMAN ===");
    console.log("  ", JSON.stringify(out.iconCount));
    for (const i of out.iconSample) console.log(`  ${i.cls.padEnd(32)} ${String(i.w).padStart(5)}x${String(i.h).padEnd(5)} family=${i.family}`);

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
