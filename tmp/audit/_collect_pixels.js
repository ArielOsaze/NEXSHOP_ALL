/* Kumpulkan region elemen teks + screenshot, untuk diukur kontrasnya dari
 * PIKsel oleh Python.
 *
 * KENAPA PERLU
 *   Probe berbasis getComputedStyle melaporkan kontras 1:1 pada tombol
 *   Bootstrap. Itu mencurigakan: Bootstrap 5.3 memberi .btn-primary sebuah
 *   `background-image: linear-gradient(...)`, dan `backgroundColor` tetap
 *   transparan. Probe lalu jatuh ke latar leluhur yang terang dan menghitung
 *   rasio palsu. Satu-satunya cara tahu warna yang benar-benar terlihat
 *   adalah membaca pikselnya.
 *
 * KELUARAN
 *   tmp/audit/shot-<view>-<theme>.png   screenshot full-page
 *   tmp/audit/regions.json              daftar elemen + rect + warna komputasi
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
    "/settings/store": { store_name: "NexShop", tagline: "Top up cepat", whatsapp: "628123456789" },
    "/notifications": { notifications: [], unread: 0 },
    "/admin/approvals": { approvals: [] },
    "/admin/stats/overview": { total_revenue: 128450000, total_orders: 8421, total_users: 1523, revenue_today: 2450000, orders_today: 63, users_today: 12, revenue_series: [{ label: "Sen", value: 1200000 }] },
    "/admin/stats/system-health": { status: "ok" },
    "/products": [{ id: "p1", name: "Akun Premium 1 Bulan", price: 25000, stock: 10, category: "Akun", active: true }],
    "/orders": [{ id: "o1", order_id: "TRX-0001", product_name: "Akun Premium", amount: 25000, status: "success", created_at: new Date().toISOString() }],
    "/users/list": { users: [], total: 0 },
    "/settings/wa-api/status": { connected: false },
    "/ratings/admin/summary": { average: 4.8, total: 120 }
};

/* Ambil elemen teks yang terlihat, beserta rect-nya di koordinat HALAMAN
   (bukan viewport) supaya cocok dengan screenshot full-page. */
const COLLECT = `(() => {
    const out = [];
    const nodes = [...document.querySelectorAll("body *")];
    for (const el of nodes) {
        if (!el.offsetParent) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) < 0.05) continue;

        /* Hanya elemen yang punya teks sendiri. */
        const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
        if (!own.length) continue;

        const r = el.getBoundingClientRect();
        if (r.width < 6 || r.height < 6) continue;
        if (r.bottom < 0 || r.top > 20000) continue;

        /* WAJIB: buang elemen yang TER-CLIP leluhurnya.
           Contoh nyata: .sidebar-section-items punya max-height:0 +
           overflow:hidden saat grup tertutup. Elemen di dalamnya tetap
           melaporkan rect yang wajar, tapi TIDAK terlihat sama sekali.
           Kalau tidak dibuang, pengukuran piksel di rect itu membaca latar
           sidebar dua kali dan melaporkan kontras ~1:1 yang palsu. */
        let clipped = false;
        for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
            const acs = getComputedStyle(a);
            if (acs.overflow === "hidden" || acs.overflowY === "hidden" ||
                acs.overflow === "clip" || acs.overflowY === "clip") {
                const ar = a.getBoundingClientRect();
                /* Keluar dari kotak klip = tidak terlihat. */
                if (r.bottom <= ar.top + 1 || r.top >= ar.bottom - 1 ||
                    r.right <= ar.left + 1 || r.left >= ar.right - 1) {
                    clipped = true; break;
                }
            }
        }
        if (clipped) continue;

        /* Lebar/tinggi yang benar-benar terlihat di dalam viewport halaman. */
        const visTop = Math.max(r.top, 0);
        const visBottom = Math.min(r.bottom, document.documentElement.scrollHeight);

        out.push({
            text: el.textContent.trim().slice(0, 40),
            cls: (el.className || "").toString().slice(0, 60),
            tag: el.tagName,
            /* Koordinat halaman. */
            x: Math.round(r.left + window.scrollX),
            y: Math.round(r.top + window.scrollY),
            w: Math.round(r.width),
            h: Math.round(r.height),
            visTop: Math.round(visTop),
            visBottom: Math.round(visBottom),
            fontSize: parseFloat(cs.fontSize),
            bold: parseInt(cs.fontWeight, 10) >= 700,
            computedColor: cs.color,
            computedBg: cs.backgroundColor,
            hasBgImage: cs.backgroundImage !== "none"
        });
    }
    return out;
})()`;

(async () => {
    /* SATU server, SATU origin: `/` dan `/api` dilayani bersama, persis
       seperti nginx di produksi. Memisah port akan diblokir oleh
       `connect-src 'self'` dan membuat seluruh data gagal dimuat. */
    const server = http.createServer((req, res) => {
        const url = new URL(req.url, "http://localhost");

        if (url.pathname.startsWith("/api/")) {
            const p = url.pathname.replace(/^\/api/, "");
            const keys = Object.keys(MOCK).sort((a, b) => b.length - a.length);
            const hit = keys.find((k) => p === k || p.startsWith(k));
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify(hit ? MOCK[hit] : { success: true, data: [], items: [] }));
            return;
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

    await page.evaluateOnNewDocument(() => {
        try {
            sessionStorage.setItem("nexshop-admin-token", "mock");
            sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
            sessionStorage.setItem("nexshop_admin_last_activity", String(Date.now()));
        } catch { /* ignore */ }
    });

    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 2600));

    const all = {};
    for (const theme of ["dark", "light"]) {
        await page.evaluate((t) => {
            document.documentElement.setAttribute("data-theme", t);
            document.documentElement.dataset.theme = t;
            document.documentElement.setAttribute("data-bs-theme", t);
            document.documentElement.classList.toggle("dark", t === "dark");
            localStorage.setItem("nexshop-admin-theme", t);
        }, theme);
        await new Promise((r) => setTimeout(r, 500));

        for (const view of ["dashboard", "products", "waApi", "settings"]) {
            await page.evaluate((v) => switchView(v), view);
            await new Promise((r) => setTimeout(r, 800));
            await page.evaluate(() => window.scrollTo(0, 0));
            await new Promise((r) => setTimeout(r, 250));

            const regions = await page.evaluate(COLLECT);
            const shot = `shot-${view}-${theme}.png`;
            await page.screenshot({ path: path.join(__dirname, shot), fullPage: true });
            all[`${view}-${theme}`] = regions;
        }
    }

    fs.writeFileSync(path.join(__dirname, "regions.json"), JSON.stringify(all, null, 2));
    console.log("OK: " + Object.keys(all).length + " set region + screenshot");

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
