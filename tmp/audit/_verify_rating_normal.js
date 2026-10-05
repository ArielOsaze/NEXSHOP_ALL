/* Pastikan perbaikan penjaga TIDAK merusak kasus normal.
 *
 * KENAPA PERLU
 *   Saya mengubah urutan: body dibaca sebelum memeriksa res.ok. Perubahan itu
 *   memperbaiki kasus 503, tapi bisa merusak kasus sukses kalau salah - mis.
 *   kalau `json.data` yang valid justru terlewat.
 *
 * TIGA KEADAAN DIUJI
 *   1. Sukses dengan data  -> tabel terisi, penghitung halaman benar.
 *   2. Sukses tanpa data   -> pesan "tidak ada ulasan", tombol mati.
 *   3. Error lain (500)    -> pesan error yang jelas, bukan crash.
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

const BASE = {
    "/settings/me": { id: 1, fullname: "Ariel Budi", email: "nexshop.my.id@gmail.com", role: "admin", email_verified: true },
    "/settings/security-pin": { configured: true },
    "/notifications": { notifications: [], unread: 0 },
    "/admin/stats/system-health": { status: "online", memory: { heap_used_mb: 42 }, node_version: "v20.11.0", uptime_seconds: 7200, database: { latency_ms: 12 } },
    "/admin/stats/overview": { total_revenue: 1000, revenue_series: [] },
    "/products": [], "/orders": []
};

const KASUS = {
    "sukses dengan data": {
        status: 200,
        body: {
            data: [
                { created_at: "2026-09-20T10:00:00Z", order_id: "TP001", buyer_name: "Budi", is_guest: false, score: 5, comment: "Mantap" },
                { created_at: "2026-09-21T11:00:00Z", order_id: "TP002", buyer_name: "Siti", is_guest: true, score: 4, comment: "Cepat" }
            ],
            meta: { page: 2, totalPages: 5, total: 47 }
        }
    },
    "sukses tanpa data": {
        status: 200,
        body: { data: [], meta: { page: 1, totalPages: 1, total: 0 } }
    },
    "error lain 500": {
        status: 500,
        body: { message: "Terjadi kesalahan di server." }
    }
};

(async () => {
    let kasusAktif = "sukses dengan data";

    const server = http.createServer((req, res) => {
        const u = new URL(req.url, "http://localhost");
        if (u.pathname.startsWith("/api/")) {
            const p = u.pathname.replace(/^\/api/, "");
            if (p.startsWith("/ratings/admin")) {
                const k = KASUS[kasusAktif];
                res.writeHead(k.status, { "Content-Type": "application/json" });
                return res.end(JSON.stringify(k.body));
            }
            const hit = Object.keys(BASE).find((k) => p === k || p.startsWith(k));
            res.writeHead(200, { "Content-Type": "application/json" });
            return res.end(JSON.stringify(hit ? BASE[hit] : { success: true, data: [], items: [] }));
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
    const page = await browser.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push("PAGEERROR " + String(e.message).slice(0, 110)));

    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
        sessionStorage.setItem("nexshop-admin-token", "mock");
        sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
        sessionStorage.setItem("nexshop_admin_last_activity", String(Date.now()));
    });
    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 2500));

    /* Buka view ratings sekali. */
    await page.evaluate(() => {
        const l = document.querySelector('#sidebarNav .nav-link[data-view="ratings"]');
        if (l) l.click(); else if (typeof switchView === "function") switchView("ratings");
    });
    await new Promise((r) => setTimeout(r, 2500));

    for (const nama of Object.keys(KASUS)) {
        kasusAktif = nama;
        errs.length = 0;

        /* Panggil ulang loadAdminRatings untuk mengambil kasus baru. */
        await page.evaluate(() => { if (typeof loadAdminRatings === "function") loadAdminRatings(1); });
        await new Promise((r) => setTimeout(r, 2000));

        const out = await page.evaluate(() => {
            const tb = document.getElementById("adminRatingsTbody");
            const info = document.getElementById("ratingPageInfo");
            const prev = document.getElementById("btnRatingPrev");
            const next = document.getElementById("btnRatingNext");
            return {
                baris: tb ? tb.querySelectorAll("tr").length : 0,
                isi: tb ? tb.textContent.replace(/\s+/g, " ").trim().slice(0, 150) : null,
                info: info ? info.textContent.trim() : null,
                prevMati: prev ? prev.disabled : null,
                nextMati: next ? next.disabled : null
            };
        });

        console.log(`\n════════ ${nama} ════════`);
        console.log("  baris tabel :", out.baris);
        console.log("  isi         :", JSON.stringify(out.isi));
        console.log("  info halaman:", JSON.stringify(out.info));
        console.log("  tombol prev :", out.prevMati, "| next:", out.nextMati);
        console.log("  error       :", errs.length ? errs.join(" | ") : "tidak ada");

        /* Penilaian per kasus. */
        if (nama === "sukses dengan data") {
            const ok = out.baris === 2 && /Halaman 2 dari 5 \(47 ulasan\)/.test(out.info || "");
            console.log("  ->", ok ? "BENAR (2 baris, penghitung sesuai meta)" : "SALAH");
        } else if (nama === "sukses tanpa data") {
            const ok = /Tidak ada ulasan ditemukan/.test(out.isi || "");
            console.log("  ->", ok ? "BENAR (pesan kosong yang tepat)" : "SALAH");
        } else {
            const ok = /Terjadi kesalahan di server/.test(out.isi || "");
            console.log("  ->", ok ? "BENAR (pesan dari server ditampilkan)" : "SALAH");
        }
    }

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
