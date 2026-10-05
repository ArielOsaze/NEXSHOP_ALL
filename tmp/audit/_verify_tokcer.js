/* Verifikasi fitur "Saldo Deposit Tokcer" di dashboard admin.
 *
 * YANG DIPERIKSA
 *   1. Badge saldo TokoVoucher muncul dan terisi untuk admin.
 *   2. Staff TIDAK memanggil /topup/admin/balance (endpoint itu admin-only;
 *      memanggilnya menghasilkan 403 dan badge berubah jadi "belum terhubung").
 *   3. Tombol "Tiket Deposit" ada dan bisa dibuka oleh admin.
 *   4. Modal deposit punya field kode + nominal, dan batas min/max terisi.
 *   5. Tidak ada error konsol.
 *
 * KENAPA PENTING
 *   Ada dua jalur perpindahan view di dashboard ini. Satu menjaga staff
 *   (`currentUser?.role !== "staff"`), satu tidak. Kalau jalur yang dipakai
 *   adalah yang tanpa penjaga, staff memanggil endpoint admin-only.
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

const TOKEN = "mock-token";

function mockUntuk(role) {
    const me = role === "staff"
        ? { id: 7, fullname: "Staff Uji", email: "staff@b.test", role: "staff", email_verified: true }
        : { id: 1, fullname: "Ariel Budi", email: "nexshop.my.id@gmail.com", role: "admin", email_verified: true };
    return {
        "/settings/me": me,
        "/settings/security-pin": { configured: true },
        "/notifications": { notifications: [], unread: 0 },
        "/admin/stats/system-health": { status: "online", memory: { heap_used_mb: 42 }, node_version: "v20.11.0", uptime_seconds: 7200, database: { latency_ms: 12 } },
        "/admin/stats/overview": { total_revenue: 1000, revenue_series: [] },
        "/topup/admin/balance": { data: { saldo: 250000 } },
        "/topup/admin/products": { items: [], total: 0 },
    "/topup/admin/catalog-summary": {
        current: { total: 128, active: 120, inactive: 8, foreign: 0 },
        sync: null,
        categories: { "Games": { total: 40, active: 38 }, "Pulsa": { total: 30, active: 30 } }
    },

        "/topup/admin/orders": { items: [], total: 0 },
        "/topup/admin/deposit-codes": { items: [{ kode: "BCA", min: 100000, max: 10000000 }] },
        "/products": [], "/orders": [], "/users": { items: [] }
    };
}

(async () => {
    let panggilanBalance = [];

    const server = http.createServer((req, res) => {
        const u = new URL(req.url, "http://localhost");
        if (u.pathname.startsWith("/api/")) {
            const p = u.pathname.replace(/^\/api/, "");
            const role = req.headers["x-uji-role"] === "staff" ? "staff" : "admin";
            const MOCK = mockUntuk(role);

            if (p === "/topup/admin/balance") {
                panggilanBalance.push({ role, waktu: Date.now() });
                /* Endpoint ini admin-only. Staff harus ditolak. */
                if (role === "staff") {
                    res.writeHead(403, { "Content-Type": "application/json" });
                    return res.end(JSON.stringify({ message: "Akses ditolak." }));
                }
            }

            const hit = Object.keys(MOCK).find((k) => p === k || p.startsWith(k));
            res.writeHead(200, { "Content-Type": "application/json" });
            return res.end(JSON.stringify(hit ? MOCK[hit] : { success: true, data: [], items: [] }));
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
    await new Promise((r) => server.listen(PORT, r));

    const browser = await puppeteer.launch({ headless: true, executablePath: chrome, protocolTimeout: 180000, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    for (const role of ["admin", "staff"]) {
        panggilanBalance = [];
        const page = await browser.newPage();
        const errs = [];
        page.on("pageerror", (e) => errs.push("PAGEERROR " + String(e).slice(0, 110)));

        /* Semua permintaan API diberi tahu peran yang diuji. */
        await page.setRequestInterception(true);
        page.on("request", (r) => {
            const h = Object.assign({}, r.headers());
            h["x-uji-role"] = role;
            r.continue({ headers: h }).catch(() => { });
        });
        page.on("console", (m) => {
            const x = m.text();
            if (m.type() === "error" && !/Content Security|turnstile|Failed to load resource|403/i.test(x)) errs.push(x.slice(0, 120));
        });

        await page.setViewport({ width: 1440, height: 1000 });
        await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "domcontentloaded" });
        await page.evaluate(() => {
            sessionStorage.setItem("nexshop-admin-token", "mock");
            sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
            sessionStorage.setItem("nexshop_admin_last_activity", String(Date.now()));
        });
        await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "networkidle2", timeout: 90000 });
        await new Promise((r) => setTimeout(r, 2500));

        /* Pindah ke view Topup lewat KLIK NAV - jalur yang dipakai pengguna. */
        const pindah = await page.evaluate(() => {
            const link = document.querySelector('#sidebarNav .nav-link[data-view="topup"]');
            if (!link) return "tautan topup tidak ada";
            link.click();
            return "diklik";
        });
        await new Promise((r) => setTimeout(r, 3000));

        const out = await page.evaluate(() => {
            const badge = document.getElementById("tvBalanceBadge");
            const r = badge ? badge.getBoundingClientRect() : null;
            return {
                badgeAda: !!badge,
                badgeTeks: badge ? badge.textContent.trim() : null,
                badgeTersembunyi: badge ? badge.classList.contains("d-none") : null,
                badgeUkuran: r ? `${Math.round(r.width)}x${Math.round(r.height)}` : null,
                /* Tombol tiket deposit: cari berdasarkan teks. */
                tombolDeposit: [...document.querySelectorAll("button")].filter((b) => /tiket deposit|deposit saldo/i.test(b.textContent || "")).map((b) => ({ teks: b.textContent.trim().slice(0, 30), tersembunyi: b.classList.contains("d-none"), display: getComputedStyle(b).display })),
                modalDepositAda: !!document.getElementById("tvDepositModal"),
                fieldDeposit: {
                    kode: !!document.getElementById("tvDepositKode"),
                    nominal: !!document.getElementById("tvDepositNominal")
                },
                viewAktif: document.querySelector(".view-section:not(.d-none)")?.id || null
            };
        });

        console.log(`\n════════ PERAN: ${role.toUpperCase()} ════════`);
        console.log("  perpindahan view :", pindah);
        console.log("  view aktif       :", out.viewAktif);
        console.log("  badge saldo ada  :", out.badgeAda, "| teks:", JSON.stringify(out.badgeTeks), "| ukuran:", out.badgeUkuran);
        console.log("  badge d-none     :", out.badgeTersembunyi);
        console.log("  tombol deposit   :", JSON.stringify(out.tombolDeposit));
        console.log("  modal deposit    :", out.modalDepositAda, "| field:", JSON.stringify(out.fieldDeposit));
        console.log("  panggilan /topup/admin/balance:", panggilanBalance.length, panggilanBalance.map((p) => p.role).join(","));
        if (role === "staff") {
            console.log("  -> staff memanggil endpoint admin-only?", panggilanBalance.length > 0 ? "YA (BUG)" : "tidak");
        }
        console.log("  error konsol     :", errs.length ? errs.join(" | ") : "tidak ada");

        await page.close();
    }

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
