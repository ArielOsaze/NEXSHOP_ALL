/* Audit UI dashboard admin — VERSI 2 (origin tunggal, setia produksi).
 *
 * KOREKSI DARI VERSI 1
 *   Versi 1 menyajikan halaman di port 4701 dan API di port 3000. Karena CSP
 *   produksi memuat `connect-src 'self'`, seluruh panggilan API DIBLOKIR.
 *   Akibatnya gerbang akses tidak pernah terbuka, overlay-nya tetap menutupi
 *   layar, dan klik pertama ke tombol tema jatuh ke overlay — sehingga
 *   muncul kesimpulan palsu "toggle tema rusak".
 *
 *   Produksi menyajikan `/` dan `/api` dari ORIGIN YANG SAMA (nginx). Harness
 *   ini melakukan hal yang sama: satu server di port 3000 melayani berkas
 *   statis DAN /api. Karena `window.location.port === "3000"`, dashboard.js
 *   memakai API_BASE = "/api" — persis seperti di produksi.
 *
 * YANG DIUKUR
 *   Per view, di tema gelap dan terang:
 *     - view benar-benar tampil & gerbang terbuka
 *     - overflow horizontal + elemen yang melampaui layar
 *     - teks yang bertabrakan (dengan lebar tumpang tindih yang dilaporkan)
 *     - kontras teks dari nilai terkomputasi, dengan alpha dikomposit
 *   Plus: toggle tema (klik → berubah → bertahan setelah reload) dan ponsel.
 */
const fs = require("fs");
const path = require("path");
const http = require("http");
const puppeteer = require(path.join(__dirname, "..", "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const chrome = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"
].find(fs.existsSync);

const ROOT = path.join(__dirname, "..", "..");
const FRONTEND = path.join(ROOT, "nexshop-frontend");
const PORT = 3000;

const CSP = [
    "default-src 'self'",
    "script-src 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com",
    "script-src-attr 'none'",
    "style-src-elem 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com 'unsafe-inline'",
    "style-src-attr 'none'",
    "font-src 'self' data: https://cdn.jsdelivr.net https://cdnjs.cloudflare.com",
    "img-src 'self' data: https://api.qrserver.com https://img.icons8.com",
    "connect-src 'self'",
    "object-src 'none'",
    "frame-src 'none'"
].join("; ");

const LONG = "PengumumanTurnamenEsportsInternasionalDenganNamaSangatPanjangTanpaSpasiSamaSekali";

const MOCK = {
    "/settings/me": { id: "u1", fullname: "Ariel Admin", email: "admin@nexshop.test", role: "admin" },
    "/settings/security-pin": { configured: true },
    "/settings/store": { store_name: "NexShop", tagline: "Top up cepat & aman", whatsapp: "628123456789", logo_url: "" },
    "/settings/api-keys": { keys: [] },
    "/settings/runtime-config": { items: [] },
    "/notifications": { notifications: [], unread: 0 },
    "/admin/approvals": { approvals: [] },
    "/admin/stats/overview": {
        total_revenue: 128450000, total_orders: 8421, total_users: 1523,
        revenue_today: 2450000, orders_today: 63, users_today: 12,
        revenue_series: [{ label: "Sen", value: 1200000 }, { label: "Sel", value: 1800000 }, { label: "Rab", value: 2400000 }]
    },
    "/admin/stats/system-health": { status: "ok", items: [] },
    "/admin/stats/ai-insights": { insights: [] },
    "/stats/admin/leaderboard": { leaders: [] },
    "/products": [
        { id: "p1", name: "Akun Premium 1 Bulan", price: 25000, stock: 10, category: "Akun", active: true, image_url: "" },
        { id: "p2", name: LONG, price: 1250000, stock: 0, category: "Paket Spesial Sekali", active: false, image_url: "" }
    ],
    "/orders": [
        { id: "o1", order_id: "TRX-0001", product_name: "Akun Premium 1 Bulan", amount: 25000, status: "success", created_at: new Date().toISOString(), customer_name: "Budi Santoso" },
        { id: "o2", order_id: "TRX-0002", product_name: LONG, amount: 1250000, status: "pending", created_at: new Date().toISOString(), customer_name: "Siti Nurhaliza Dewi Anggraini" }
    ],
    "/topup/admin/orders": { orders: [], total: 0 },
    "/topup/admin/balance": { balance: 5000000, currency: "IDR" },
    "/topup/admin/products": { products: [], total: 0 },
    "/users/list": { users: [{ id: "u1", fullname: "Budi Santoso Wibowo", email: "budi@example.test", role: "customer", balance: 50000, verified: true }], total: 1 },
    "/promo/all": { promos: [] },
    "/marketplace-promos/all": { promos: [] },
    "/promo-codes": { codes: [] },
    "/ratings/admin/summary": { average: 4.8, total: 120, distribution: { 5: 100, 4: 15, 3: 5, 2: 0, 1: 0 } },
    "/ratings/admin": { ratings: [], total: 0 },
    "/ratings/admin/custom": { testimonials: [] },
    "/music/admin": { tracks: [] },
    "/ai/knowledge": { items: [] },
    "/admin/ai/status": { providers: [] },
    "/admin/ai/logs": { logs: [] },
    "/auth/admin/blocked-ips": { blocked: [] },
    "/auth/admin/login-activity": { activity: [], total: 0 },
    "/wa-marketing/campaigns": { campaigns: [] },
    "/wa-marketing/contacts": { contacts: [] },
    "/settings/wa-api/status": { connected: false, status: "disconnected" },
    "/reseller/admin/tiers": { tiers: [] },
    "/reseller/admin/applications": { applications: [] },
    "/reseller/admin/stats": { total: 0 },
    "/editorial/articles": { articles: [] },
    "/admin/stats/export-orders": { ok: true }
};

const VIEWS = [
    "dashboard", "stats", "topSpenders", "orders", "topup", "products", "promo",
    "promocodes", "marketplacepromo", "ratings", "users", "reseller", "editorial",
    "aimgmt", "musicplayer", "settings", "loginActivity", "waApi", "approvals"
];

function startServer() {
    return new Promise((resolve) => {
        const server = http.createServer((req, res) => {
            const url = new URL(req.url, "http://localhost");

            /* ── API tiruan ── */
            if (url.pathname.startsWith("/api/")) {
                const p = url.pathname.replace(/^\/api/, "");
                const keys = Object.keys(MOCK).sort((a, b) => b.length - a.length);
                const hit = keys.find((k) => p === k || p.startsWith(k + "/") || p.startsWith(k + "?"));
                res.writeHead(200, { "Content-Type": "application/json" });
                res.end(JSON.stringify(hit ? MOCK[hit] : { success: true, data: [], items: [], total: 0 }));
                return;
            }

            /* ── berkas statis ── */
            let file = decodeURIComponent(url.pathname);
            if (file === "/admin/dashboard") file = "/admin/dashboard.html";
            if (file === "/admin/login") file = "/admin/login.html";
            if (file === "/") file = "/index.html";
            const full = path.join(FRONTEND, file);
            if (!full.startsWith(FRONTEND) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
                res.writeHead(404).end("not found");
                return;
            }
            const ext = path.extname(full);
            const types = {
                ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
                ".js": "text/javascript; charset=utf-8", ".webp": "image/webp",
                ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json",
                ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff"
            };
            const headers = { "Content-Type": types[ext] || "application/octet-stream" };
            if (ext === ".html") headers["Content-Security-Policy"] = CSP;
            res.writeHead(200, headers);
            res.end(fs.readFileSync(full));
        });
        server.listen(PORT, () => resolve(server));
    });
}

/* Kontras: nilai terkomputasi, alpha dikomposit ke latar efektif. */
const CONTRAST_PROBE = `(() => {
    const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const lum = (r, g, b) => 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    const parse = (c) => {
        const m = String(c).match(/rgba?\\(([^)]+)\\)/);
        if (!m) return null;
        const p = m[1].split(/[,\\s/]+/).filter(Boolean).map(Number);
        return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
    };
    const bgOf = (el) => {
        let n = el;
        while (n && n !== document.documentElement) {
            const c = parse(getComputedStyle(n).backgroundColor);
            if (c && c.a > 0.9) return c;
            n = n.parentElement;
        }
        const b = parse(getComputedStyle(document.body).backgroundColor);
        return b && b.a > 0.9 ? b : { r: 255, g: 255, b: 255, a: 1 };
    };

    const out = { samples: 0, fails: [] };
    const nodes = [...document.querySelectorAll("body *")].filter((el) => {
        if (!el.offsetParent) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) return false;
        return [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
    });

    for (const el of nodes.slice(0, 1500)) {
        const cs = getComputedStyle(el);
        const fg = parse(cs.color);
        if (!fg || fg.a === 0) continue;
        const bg = bgOf(el);
        const eff = { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) };
        const size = parseFloat(cs.fontSize);
        const bold = parseInt(cs.fontWeight, 10) >= 700;
        const need = (size >= 24 || (bold && size >= 18.66)) ? 3 : 4.5;
        const L1 = lum(eff.r, eff.g, eff.b), L2 = lum(bg.r, bg.g, bg.b);
        const cr = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
        out.samples += 1;
        if (cr < need) {
            out.fails.push({
                text: el.textContent.trim().slice(0, 34), ratio: Math.round(cr * 100) / 100, need,
                size: Math.round(size), cls: (el.className || "").toString().slice(0, 44),
                fg: cs.color, bg: "rgb(" + bg.r + "," + bg.g + "," + bg.b + ")"
            });
        }
    }
    out.worst = out.fails.sort((a, b) => a.ratio - b.ratio).slice(0, 14);
    return out;
})()`;

const OVERFLOW_PROBE = `(() => {
    const de = document.documentElement, vw = de.clientWidth;
    const wide = [];
    for (const el of document.querySelectorAll("body *")) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        /* Hanya elemen yang benar-benar terlihat. */
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) continue;
        if (r.right > vw + 2) {
            let n = el.parentElement, inScroller = false;
            while (n && n !== document.body) {
                const ox = getComputedStyle(n).overflowX;
                if (ox === "auto" || ox === "scroll") { inScroller = true; break; }
                n = n.parentElement;
            }
            if (!inScroller) wide.push({
                tag: el.tagName, cls: (el.className || "").toString().slice(0, 44),
                right: Math.round(r.right), over: Math.round(r.right - vw),
                text: (el.textContent || "").trim().slice(0, 28)
            });
        }
    }
    return { scrollW: de.scrollWidth, clientW: vw, escapees: wide.slice(0, 12) };
})()`;

/* Tabrakan: hanya elemen yang benar-benar terlihat dan berada di viewport.
   Leluhur/keturunan dilewati karena teks di dalam kartu memang "menimpa"
   kartunya sendiri. Tumpang tindih di bawah 12px diabaikan (padding/garis). */
const OVERLAP_PROBE = `(() => {
    const vis = (el) => {
        if (!el.offsetParent) return false;
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden") return false;
        const r = el.getBoundingClientRect();
        return r.width > 6 && r.height > 6;
    };
    const sel = "h1,h2,h3,h4,h5,label,.card-title,.stat-value,.stat-label,button,.nav-link,.sidebar-section-toggle,.badge";
    const nodes = [...document.querySelectorAll(sel)].filter((el) => vis(el) && el.textContent.trim().length > 1);
    const boxes = nodes.map((el) => {
        const r = el.getBoundingClientRect();
        return { el, text: el.textContent.trim().slice(0, 24), x: r.x, y: r.y, w: r.width, h: r.height };
    });
    const out = [];
    for (let i = 0; i < boxes.length; i += 1) {
        for (let j = i + 1; j < boxes.length; j += 1) {
            const a = boxes[i], b = boxes[j];
            if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
            /* Lewati bila salah satu adalah leluhur lewat parentElement chain. */
            let p = a.el.parentElement, anc = false;
            while (p) { if (p === b.el) { anc = true; break; } p = p.parentElement; }
            p = b.el.parentElement;
            while (p) { if (p === a.el) { anc = true; break; } p = p.parentElement; }
            if (anc) continue;
            const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
            const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
            if (ox > 12 && oy > 12) out.push(a.text + " x " + b.text + " (" + Math.round(ox) + "x" + Math.round(oy) + ")");
        }
    }
    return out.slice(0, 12);
})()`;

async function seed(page, theme) {
    await page.evaluateOnNewDocument((t) => {
        try {
            sessionStorage.setItem("nexshop-admin-token", "mock-token-local-audit");
            /* Kondisi normal admin yang PIN-nya sudah diverifikasi di tab ini. */
            sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
            sessionStorage.setItem("nexshop_admin_last_activity", String(Date.now()));
            if (t) localStorage.setItem("nexshop-admin-theme", t);
            else localStorage.removeItem("nexshop-admin-theme");
        } catch { /* ignore */ }
    }, theme);
}

(async () => {
    if (!chrome) throw new Error("Chrome tidak ditemukan");
    const server = await startServer();
    const browser = await puppeteer.launch({
        headless: true, executablePath: chrome,
        args: ["--no-sandbox", "--disable-dev-shm-usage"]
    });

    const report = { meta: {}, views: {}, contrast: {}, toggle: {}, mobile: {}, consoleErrors: [] };

    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 1000 });
    await seed(page, null);

    const errs = [];
    page.on("console", (m) => {
        const t = m.text();
        if (m.type() !== "error" && !/Content Security Policy/i.test(t)) return;
        errs.push(t.slice(0, 180));
    });
    page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message.slice(0, 160)));

    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 3000));

    report.meta = await page.evaluate(() => ({
        gateOpen: !!document.getElementById("adminGateOverlay")?.classList.contains("is-open"),
        gateDisplay: getComputedStyle(document.getElementById("adminGateOverlay")).display,
        theme: document.documentElement.getAttribute("data-theme"),
        bsTheme: document.documentElement.getAttribute("data-bs-theme"),
        user: document.getElementById("topbarUserName")?.textContent?.trim() || null
    }));

    /* ── Semua view ────────────────────────────────────────────────────── */
    for (const view of VIEWS) {
        const ok = await page.evaluate((v) => {
            if (typeof switchView !== "function") return false;
            switchView(v);
            return true;
        }, view);
        if (!ok) { report.views[view] = { error: "switchView tidak tersedia" }; continue; }
        await new Promise((r) => setTimeout(r, 800));

        const m = await page.evaluate(`(() => {
            const t = document.getElementById("view-${view}");
            return {
                exists: !!t,
                visible: t ? !t.classList.contains("d-none") : false,
                height: t ? Math.round(t.getBoundingClientRect().height) : 0,
                textLen: t ? t.textContent.trim().length : 0,
                visibleSections: [...document.querySelectorAll(".view-section")].filter((s) => !s.classList.contains("d-none")).length
            };
        })()`);
        m.overflow = await page.evaluate(OVERFLOW_PROBE);
        m.overlaps = await page.evaluate(OVERLAP_PROBE);
        report.views[view] = m;
    }

    /* ── Kontras tema gelap & terang ───────────────────────────────────── */
    for (const theme of ["dark", "light"]) {
        await page.evaluate((t) => {
            document.documentElement.setAttribute("data-theme", t);
            document.documentElement.dataset.theme = t;
            document.documentElement.setAttribute("data-bs-theme", t);
            document.documentElement.classList.toggle("dark", t === "dark");
            localStorage.setItem("nexshop-admin-theme", t);
        }, theme);
        await new Promise((r) => setTimeout(r, 600));

        const perView = {};
        for (const v of ["dashboard", "orders", "products", "settings", "stats", "waApi"]) {
            await page.evaluate((view) => switchView(view), v);
            await new Promise((r) => setTimeout(r, 650));
            perView[v] = await page.evaluate(CONTRAST_PROBE);
        }
        report.contrast[theme] = perView;
    }
    await page.close();

    /* ── Toggle tema: klik → berubah → bertahan ────────────────────────── */
    const tPage = await browser.newPage();
    await tPage.setViewport({ width: 1440, height: 1000 });
    await seed(tPage, "dark");
    await tPage.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "networkidle2" });
    await new Promise((r) => setTimeout(r, 2600));

    const gateOk = await tPage.evaluate(() => !!document.getElementById("adminGateOverlay")?.classList.contains("is-open"));
    const t0 = await tPage.evaluate(() => ({
        theme: document.documentElement.getAttribute("data-theme"),
        stored: localStorage.getItem("nexshop-admin-theme"),
        aria: document.getElementById("themeToggle")?.getAttribute("aria-pressed")
    }));

    await tPage.click("#themeToggle");
    await new Promise((r) => setTimeout(r, 700));
    const t1 = await tPage.evaluate(() => ({
        theme: document.documentElement.getAttribute("data-theme"),
        stored: localStorage.getItem("nexshop-admin-theme"),
        aria: document.getElementById("themeToggle")?.getAttribute("aria-pressed"),
        bg: getComputedStyle(document.body).backgroundColor
    }));

    await tPage.reload({ waitUntil: "networkidle2" });
    await new Promise((r) => setTimeout(r, 2400));
    const t2 = await tPage.evaluate(() => ({
        theme: document.documentElement.getAttribute("data-theme"),
        bg: getComputedStyle(document.body).backgroundColor
    }));

    /* Klik kedua: harus kembali ke gelap. */
    await tPage.click("#themeToggle");
    await new Promise((r) => setTimeout(r, 700));
    const t3 = await tPage.evaluate(() => ({
        theme: document.documentElement.getAttribute("data-theme"),
        stored: localStorage.getItem("nexshop-admin-theme")
    }));

    report.toggle = { gateOpenBeforeClick: gateOk, start: t0, afterClick1: t1, afterReload: t2, afterClick2: t3 };
    await tPage.close();

    /* ── Ponsel ────────────────────────────────────────────────────────── */
    const mPage = await browser.newPage();
    await mPage.setViewport({ width: 390, height: 844 });
    await seed(mPage, null);
    await mPage.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "networkidle2" });
    await new Promise((r) => setTimeout(r, 2600));

    report.mobile = {
        overflow: await mPage.evaluate(OVERFLOW_PROBE),
        overlaps: await mPage.evaluate(OVERLAP_PROBE),
        drawer: await mPage.evaluate(() => {
            const s = document.getElementById("sidebar");
            const r = s.getBoundingClientRect();
            return { width: Math.round(r.width), left: Math.round(r.left), offScreen: r.left < 0 };
        }),
        menuBtn: await mPage.evaluate(() => {
            const b = document.getElementById("mobileMenuToggle");
            const r = b.getBoundingClientRect();
            return { w: Math.round(r.width), h: Math.round(r.height), visible: r.width > 0 && r.height > 0 };
        })
    };

    /* Buka drawer lalu ukur lagi. */
    await mPage.click("#mobileMenuToggle").catch(() => {});
    await new Promise((r) => setTimeout(r, 700));
    report.mobile.afterOpen = await mPage.evaluate(() => {
        const s = document.getElementById("sidebar");
        const r = s.getBoundingClientRect();
        return {
            left: Math.round(r.left), width: Math.round(r.width), onScreen: r.left >= 0,
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
        };
    });
    await mPage.close();

    report.consoleErrors = [...new Set(errs)].slice(0, 14);

    await browser.close();
    server.close();

    fs.writeFileSync(path.join(__dirname, "admin-audit.json"), JSON.stringify(report, null, 2));
    console.log("OK -> tmp/audit/admin-audit.json");
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
