/* Verifikasi klaim visual pada topbar.
 *
 * KLAIM YANG DIUJI
 *   1. Ada "kotak kosong besar" di kiri topbar yang terlihat belum selesai.
 *   2. Ada "tombol kotak kosong" di sebelah tombol tema tanpa ikon.
 *   3. Nilai System Health berjarak terlalu jauh (label kiri, nilai kanan).
 *   4. Ada ruang kosong besar di bawah panel terakhir.
 *
 * Setiap klaim diubah jadi angka: ukuran, teks, dan ikon yang benar-benar
 * ada di dalam elemen.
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
    "/admin/stats/system-health": { status: "ok" },
    "/admin/stats/overview": { total_revenue: 1000, total_orders: 2, total_users: 3, revenue_series: [] },
    "/products": [{ id: "p1", name: "Produk Uji", price: 25000, stock: 1, category: "Akun", active: true }],
    "/orders": []
};

(async () => {
    const server = http.createServer((req, res) => {
        const url = new URL(req.url, "http://localhost");
        if (url.pathname.startsWith("/api/")) {
            const p = url.pathname.replace(/^\/api/, "");
            const hit = Object.keys(MOCK).find((k) => p === k || p.startsWith(k));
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

    const out = await page.evaluate(() => {
        const desc = (el) => {
            if (!el) return null;
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            return {
                tag: el.tagName,
                id: el.id || "",
                cls: String(el.className || "").slice(0, 54),
                w: Math.round(r.width), h: Math.round(r.height),
                x: Math.round(r.left), y: Math.round(r.top),
                text: (el.textContent || "").trim().slice(0, 34),
                icons: el.querySelectorAll("i, svg, img").length,
                bg: cs.backgroundColor,
                border: cs.borderTopWidth,
                display: cs.display,
                visible: r.width > 0 && r.height > 0
            };
        };

        /* Semua anak langsung topbar, supaya "kotak kosong" bisa ditunjuk. */
        const topbar = document.querySelector(".admin-topbar");
        const topbarKids = topbar ? [...topbar.children].map(desc) : [];

        /* Semua tombol di topbar. */
        const topbarButtons = topbar ? [...topbar.querySelectorAll("button")].map(desc) : [];

        /* Elemen yang punya kotak tapi TIDAK punya teks maupun ikon. */
        const emptyBoxes = [];
        for (const el of document.querySelectorAll(".admin-topbar *, .admin-topbar")) {
            const r = el.getBoundingClientRect();
            if (r.width < 24 || r.height < 24) continue;
            const hasText = (el.textContent || "").trim().length > 0;
            const hasIcon = el.querySelectorAll("i, svg, img").length > 0;
            if (!hasText && !hasIcon) {
                emptyBoxes.push({ tag: el.tagName, id: el.id, cls: String(el.className || "").slice(0, 40), w: Math.round(r.width), h: Math.round(r.height) });
            }
        }

        /* Baris System Health: jarak label ke nilai. */
        const healthRows = [];
        const healthCard = [...document.querySelectorAll(".card")].find((c) => /System Health/i.test(c.textContent || ""));
        if (healthCard) {
            for (const row of healthCard.querySelectorAll(".d-flex, .row, .tw-summary-row, tr")) {
                const kids = [...row.children];
                if (kids.length !== 2) continue;
                const a = kids[0].getBoundingClientRect(), b = kids[1].getBoundingClientRect();
                healthRows.push({
                    label: (kids[0].textContent || "").trim().slice(0, 22),
                    value: (kids[1].textContent || "").trim().slice(0, 22),
                    gap: Math.round(b.left - a.right),
                    rowW: Math.round(row.getBoundingClientRect().width)
                });
            }
        }

        /* Ruang kosong setelah elemen terakhir di view dashboard. */
        const view = document.getElementById("view-dashboard");
        const main = document.querySelector(".app-shell > main") || document.querySelector("main");
        const lastChild = view ? view.lastElementChild : null;
        const deadSpace = (view && lastChild)
            ? Math.round(view.getBoundingClientRect().bottom - lastChild.getBoundingClientRect().bottom)
            : null;

        return {
            topbarKids,
            topbarButtons,
            emptyBoxesInTopbar: emptyBoxes,
            healthRows,
            deadSpaceAfterLastPanel: deadSpace,
            viewBottom: view ? Math.round(view.getBoundingClientRect().bottom) : null,
            mainBottom: main ? Math.round(main.getBoundingClientRect().bottom) : null
        };
    });

    console.log(JSON.stringify(out, null, 2));
    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
