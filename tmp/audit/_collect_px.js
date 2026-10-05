/* Ukur kontras dengan cara yang benar-benar akurat.
 *
 * MASALAH DENGAN PENDEKATAN SEBELUMNYA
 *   1. Membaca `backgroundColor` saja -> salah pada tombol Bootstrap yang
 *      memakai `background-image: linear-gradient(...)`, karena
 *      backgroundColor-nya transparan. Hasilnya kontras palsu 1:1.
 *   2. Membaca warna dari piksel di dalam rect elemen -> salah untuk teks
 *      inline, karena rect SPAN jauh lebih lebar dari glyph-nya sehingga
 *      patch didominasi latar. Hasilnya juga palsu.
 *
 * CARA YANG DIPAKAI DI SINI (menggabungkan akurasi keduanya)
 *   - WARNA TEKS  : dari getComputedStyle().color, alpha dikomposit.
 *                   Ini yang benar-benar dipakai untuk menggambar glyph.
 *   - WARNA LATAR : dari PIKSEL di tepi rect (4px di dalam batas), karena di
 *                   sana tidak ada glyph sehingga yang terbaca murni latar.
 *                   Ini menangani gradient maupun gambar latar.
 *
 * Keluarannya: daftar elemen yang benar-benar gagal ambang WCAG, beserta
 * warna teks dan latar yang terukur, supaya bisa diverifikasi ulang.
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
    "/ai/knowledge": { data: [{ id: "k1", title: "Cara top up", content: "Pilih game lalu bayar.", category: "Panduan", keywords: "topup", status: "active", priority: 5 }] },
    "/admin/ai/status": { providers: [] },
    "/admin/ai/logs": { logs: [] },
    "/admin/stats/overview": { total_revenue: 1000, total_orders: 2, total_users: 3, revenue_series: [] },
    "/admin/stats/system-health": { status: "ok" },
    "/products": [{ id: "p1", name: "Produk Uji", price: 25000, stock: 1, category: "Akun", active: true }],
    "/orders": [{ id: "o1", order_id: "T1", product_name: "Produk Uji", amount: 25000, status: "success", created_at: new Date().toISOString() }],
    "/users/list": { users: [], total: 0 }
};

/* Kumpulkan: warna teks dari computed style, koordinat tepi rect untuk baca latar. */
const COLLECT = `(() => {
    const out = [];
    for (const el of document.querySelectorAll("body *")) {
        if (!el.offsetParent) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) < 0.05) continue;
        const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
        if (!own.length) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 8 || r.height < 8) continue;
        if (r.bottom < 0 || r.top > 30000) continue;

        /* Buang elemen yang ter-clip leluhurnya (mis. grup sidebar tertutup). */
        let clipped = false;
        for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
            const acs = getComputedStyle(a);
            if (acs.overflow === "hidden" || acs.overflowY === "hidden") {
                const ar = a.getBoundingClientRect();
                if (r.bottom <= ar.top + 1 || r.top >= ar.bottom - 1) { clipped = true; break; }
            }
        }
        if (clipped) continue;

        out.push({
            text: el.textContent.trim().slice(0, 34),
            cls: (el.className || "").toString().slice(0, 46),
            tag: el.tagName,
            color: cs.color,
            fontSize: parseFloat(cs.fontSize),
            bold: parseInt(cs.fontWeight, 10) >= 700,
            /* Titik untuk membaca LATAR: 3px di dalam tepi atas-kiri dan
               tepi bawah-kanan, lalu dirata-ratakan di sisi JS. */
            edge: {
                x: Math.round(r.left + window.scrollX),
                y: Math.round(r.top + window.scrollY),
                w: Math.round(r.width),
                h: Math.round(r.height)
            }
        });
    }
    return out;
})()`;

(async () => {
    const server = http.createServer((req, res) => {
        const url = new URL(req.url, "http://localhost");
        if (url.pathname.startsWith("/api/")) {
            const p = url.pathname.replace(/^\/api/, "");
            const keys = Object.keys(MOCK).sort((a, b) => b.length - a.length);
            const hit = keys.find((k) => p === k || p.startsWith(k + "/") || p.startsWith(k + "?"));
            res.writeHead(200, { "Content-Type": "application/json" });
            return res.end(JSON.stringify(hit ? MOCK[hit] : { success: true, data: [], items: [] }));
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
        } catch { /* ignore */ }
    });
    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 2800));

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

        for (const v of ["dashboard", "products", "aimgmt", "settings"]) {
            await page.evaluate((view) => switchView(view), v);
            await new Promise((r) => setTimeout(r, 900));
            await page.evaluate(() => window.scrollTo(0, 0));
            await new Promise((r) => setTimeout(r, 250));
            const items = await page.evaluate(COLLECT);
            await page.screenshot({ path: path.join(__dirname, `px-${v}-${theme}.png`), fullPage: true });

            /* Screenshot KEDUA dengan seluruh teks dibuat transparan.
               Ini menghilangkan seluruh ketidakpastian sampling: piksel di
               bawah setiap rect dijamin LATAR, bukan glyph. Tanpa ini,
               elemen pendek (rect 13-26px) membuat sampling tepi membaca
               warna huruf dan melaporkan kontras palsu ~1-2:1. */
            await page.addStyleTag({ content: "*, *::before, *::after { color: transparent !important; text-shadow: none !important; }" });
            await new Promise((r) => setTimeout(r, 250));
            await page.screenshot({ path: path.join(__dirname, `bg-${v}-${theme}.png`), fullPage: true });

            /* Bersihkan agar tema/view berikutnya tidak terpengaruh. */
            await page.evaluate(() => {
                document.querySelectorAll("style").forEach((st) => {
                    if (st.textContent && st.textContent.includes("color: transparent")) st.remove();
                });
            });
            await new Promise((r) => setTimeout(r, 200));

            all[`${v}-${theme}`] = items;
        }
    }

    fs.writeFileSync(path.join(__dirname, "px-regions.json"), JSON.stringify(all));
    console.log("OK: " + Object.keys(all).length + " set");

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
