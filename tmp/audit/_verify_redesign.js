/* Verifikasi redesign admin: render nyata, ukur, bandingkan dengan target.
 *
 * SATU SERVER, SATU ORIGIN. `/` dan `/api` dilayani bersama seperti nginx di
 * produksi. Memisah port akan diblokir `connect-src 'self'` dan membuat
 * seluruh data gagal dimuat — kesalahan yang sudah dua kali menyesatkan.
 *
 * YANG DIVERIFIKASI
 *   1. Semua 19 view tampil, hanya satu yang terlihat pada satu waktu.
 *   2. Blok Knowledge Base yang tadinya hilang sekarang ada dan terisi.
 *   3. Toggle tema: berubah saat diklik, bertahan setelah reload.
 *   4. Toast tidak lagi menutupi tombol tema (uji elementFromPoint).
 *   5. Kontras diukur dari PIKsel, elemen ter-clip dibuang.
 *   6. Tidak ada overflow horizontal, di desktop maupun ponsel.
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

const KB_ITEMS = [
    { id: "k1", title: "Cara top up di NexShop", content: "Pilih game, masukkan ID, lalu bayar.", category: "Panduan", keywords: "topup, cara, panduan", status: "active", priority: 5 },
    { id: "k2", title: "Jam operasional layanan pelanggan", content: "Senin sampai Sabtu, 08.00-21.00 WIB.", category: "Umum", keywords: "jam, cs, bantuan", status: "active", priority: 3 },
    { id: "k3", title: "Kebijakan pengembalian dana", content: "Dana dikembalikan bila pesanan gagal diproses.", category: "Kebijakan", keywords: "refund, gagal, dana", status: "inactive", priority: 2 }
];

const MOCK = {
    "/settings/me": { id: "u1", fullname: "Ariel Admin", email: "admin@nexshop.test", role: "admin" },
    "/settings/security-pin": { configured: true },
    "/notifications": { notifications: [], unread: 0 },
    "/ai/knowledge": { data: KB_ITEMS },
    "/admin/ai/status": { providers: [] },
    "/admin/ai/logs": { logs: [] },
    "/admin/approvals": { approvals: [] },
    "/admin/stats/overview": { total_revenue: 128450000, total_orders: 8421, total_users: 1523, revenue_today: 2450000, orders_today: 63, users_today: 12, revenue_series: [{ label: "Sen", value: 1200000 }] },
    "/admin/stats/system-health": { status: "ok" },
    "/products": [{ id: "p1", name: "Akun Premium 1 Bulan", price: 25000, stock: 10, category: "Akun", active: true }],
    "/orders": [{ id: "o1", order_id: "TRX-0001", product_name: "Akun Premium", amount: 25000, status: "success", created_at: new Date().toISOString() }],
    "/users/list": { users: [], total: 0 },
    "/settings/wa-api/status": { connected: false },
    "/ratings/admin/summary": { average: 4.8, total: 120 }
};

const VIEWS = ["dashboard", "stats", "topSpenders", "orders", "topup", "products", "promo",
    "promocodes", "marketplacepromo", "ratings", "users", "reseller", "editorial",
    "aimgmt", "musicplayer", "settings", "loginActivity", "waApi", "approvals"];

function serve() {
    return new Promise((resolve) => {
        const server = http.createServer((req, res) => {
            const url = new URL(req.url, "http://localhost");
            if (url.pathname.startsWith("/api/")) {
                const p = url.pathname.replace(/^\/api/, "");
                const keys = Object.keys(MOCK).sort((a, b) => b.length - a.length);
                const hit = keys.find((k) => p === k || p.startsWith(k + "/") || p.startsWith(k + "?"));
                res.writeHead(200, { "Content-Type": "application/json" });
                return res.end(JSON.stringify(hit ? MOCK[hit] : { success: true, data: [], items: [], total: 0 }));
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
        server.listen(PORT, () => resolve(server));
    });
}

/* Kumpulkan elemen teks + rect, buang yang ter-clip leluhurnya. */
const COLLECT = `(() => {
    const out = [];
    for (const el of document.querySelectorAll("body *")) {
        if (!el.offsetParent) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) < 0.05) continue;
        const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
        if (!own.length) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 6 || r.height < 6) continue;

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
            x: Math.round(r.left + window.scrollX), y: Math.round(r.top + window.scrollY),
            w: Math.round(r.width), h: Math.round(r.height),
            fontSize: parseFloat(cs.fontSize), bold: parseInt(cs.fontWeight, 10) >= 700
        });
    }
    return out;
})()`;

const OVERFLOW = `(() => {
    const de = document.documentElement, vw = de.clientWidth;
    const wide = [];
    for (const el of document.querySelectorAll("body *")) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) continue;
        if (r.right > vw + 2) {
            let n = el.parentElement, scroller = false;
            while (n && n !== document.body) {
                const ox = getComputedStyle(n).overflowX;
                if (ox === "auto" || ox === "scroll") { scroller = true; break; }
                n = n.parentElement;
            }
            if (!scroller) wide.push({ tag: el.tagName, cls: (el.className||"").toString().slice(0,40), over: Math.round(r.right - vw), text: (el.textContent||"").trim().slice(0,24) });
        }
    }
    return { scrollW: de.scrollWidth, clientW: vw, escapees: wide.slice(0, 10) };
})()`;

(async () => {
    if (!chrome) throw new Error("Chrome tidak ditemukan");
    const server = await serve();
    const browser = await puppeteer.launch({ headless: true, executablePath: chrome, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
    const report = { meta: {}, views: {}, kb: {}, toggle: {}, toast: {}, mobile: {}, consoleErrors: [] };

    /* ── Sesi utama ─────────────────────────────────────────────────── */
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 1000 });

    const errs = [];
    page.on("console", (m) => {
        const t = m.text();
        if (m.type() !== "error" && !/Content Security Policy/i.test(t)) return;
        errs.push(t.slice(0, 170));
    });
    page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message.slice(0, 150)));

    /* Semai SEKALI (bukan lewat evaluateOnNewDocument yang terulang di reload). */
    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
        try {
            sessionStorage.setItem("nexshop-admin-token", "mock-token-local-verify");
            sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
            sessionStorage.setItem("nexshop_admin_last_activity", String(Date.now()));
            localStorage.setItem("nexshop-admin-theme", "dark");
        } catch { /* ignore */ }
    });
    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 3000));

    report.meta = await page.evaluate(() => ({
        gateOpen: !!document.getElementById("adminGateOverlay")?.classList.contains("is-open"),
        theme: document.documentElement.getAttribute("data-theme"),
        redesignLoaded: [...document.styleSheets].some((s) => (s.href || "").includes("admin-redesign.css")),
        accent: getComputedStyle(document.documentElement).getPropertyValue("--accent").trim()
    }));

    /* ── Semua view ─────────────────────────────────────────────────── */
    for (const v of VIEWS) {
        await page.evaluate((view) => switchView(view), v);
        await new Promise((r) => setTimeout(r, 700));
        const m = await page.evaluate(`(() => {
            const t = document.getElementById("view-${v}");
            return {
                visible: t ? !t.classList.contains("d-none") : false,
                height: t ? Math.round(t.getBoundingClientRect().height) : 0,
                textLen: t ? t.textContent.trim().length : 0,
                visibleCount: [...document.querySelectorAll(".view-section")].filter((s) => !s.classList.contains("d-none")).length
            };
        })()`);
        m.overflow = await page.evaluate(OVERFLOW);
        report.views[v] = m;
    }

    /* ── Knowledge Base (blok yang tadinya hilang) ──────────────────── */
    await page.evaluate(() => switchView("aimgmt"));
    await new Promise((r) => setTimeout(r, 1600));
    report.kb = await page.evaluate(() => {
        const rows = document.querySelectorAll("#kbTableBody tr");
        return {
            tableExists: !!document.getElementById("kbTableBody"),
            rows: rows.length,
            hasHeader: !!document.querySelector("#kbTableBody")?.closest("table")?.querySelector("thead"),
            searchExists: !!document.getElementById("kbSearchInput"),
            filterExists: !!document.getElementById("kbCategoryFilter"),
            seedBtnExists: !!document.getElementById("btnAutoSeedKnowledge"),
            faqBtnExists: !!document.getElementById("btnAutoGenerateFaq"),
            firstTitle: rows[0]?.querySelector("strong")?.textContent?.trim() || null,
            tableHeight: Math.round(document.getElementById("kbTableBody")?.closest("table")?.getBoundingClientRect().height || 0)
        };
    });

    /* Uji pencarian knowledge benar-benar menyaring. */
    await page.type("#kbSearchInput", "refund");
    await new Promise((r) => setTimeout(r, 500));
    report.kb.afterSearchRows = await page.evaluate(() => document.querySelectorAll("#kbTableBody tr").length);
    await page.evaluate(() => { const el = document.getElementById("kbSearchInput"); if (el) { el.value = ""; } if (typeof filterKnowledgeTable === "function") filterKnowledgeTable(); });
    await new Promise((r) => setTimeout(r, 400));
    report.kb.afterClearRows = await page.evaluate(() => document.querySelectorAll("#kbTableBody tr").length);

    /* Tutup dulu popup/modal apa pun yang mungkin terbuka. Beberapa alur di
       dashboard memunculkan konfirmasi SweetAlert atau modal PIN; kalau itu
       terbuka, klik berikutnya akan jatuh ke popup-nya, bukan ke tombol yang
       sedang diuji — dan itu pernah menghasilkan kesimpulan palsu
       "toggle tema rusak". */
    await page.evaluate(() => {
        document.querySelectorAll(".swal2-container").forEach((el) => el.remove());
        document.querySelectorAll(".modal.show").forEach((el) => {
            if (window.bootstrap && bootstrap.Modal) {
                try { bootstrap.Modal.getInstance(el)?.hide(); } catch { /* ignore */ }
            }
            el.classList.remove("show");
            el.style.display = "none";
        });
        document.querySelectorAll(".modal-backdrop").forEach((el) => el.remove());
        document.body.classList.remove("modal-open");
        document.body.style.removeProperty("overflow");
        document.body.style.removeProperty("padding-right");
    });
    await new Promise((r) => setTimeout(r, 500));

    /* ── Toast tidak menutupi tombol tema ───────────────────────────── */
    await page.evaluate(() => { if (typeof showToast === "function") showToast("Uji toast tidak menutupi tombol tema"); });
    await new Promise((r) => setTimeout(r, 700));

    await page.evaluate(() => window.scrollTo(0, 0));
    await new Promise((r) => setTimeout(r, 300));
    report.toast = await page.evaluate(() => {
        const btn = document.getElementById("themeToggle");
        const r = btn.getBoundingClientRect();
        const cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2);
        const top = document.elementFromPoint(cx, cy);
        const toast = document.getElementById("liveToast");
        const tr = toast ? toast.getBoundingClientRect() : null;
        return {
            elementAtThemeButton: top ? top.tagName + (top.id ? "#" + top.id : "") : null,
            buttonReachable: top ? (top === btn || btn.contains(top)) : false,
            toastVisible: toast ? toast.getBoundingClientRect().height > 0 : false,
            toastRect: tr ? { top: Math.round(tr.top), bottom: Math.round(tr.bottom), left: Math.round(tr.left) } : null,
            themeButtonRect: { top: Math.round(r.top), bottom: Math.round(r.bottom), right: Math.round(r.right) }
        };
    });
    /* Klik tema SAAT toast tampil: harus tetap berfungsi. */
    const beforeToastClick = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    await page.click("#themeToggle");
    await new Promise((r) => setTimeout(r, 600));
    report.toast.themeChangedWhileToastVisible = (await page.evaluate(() => document.documentElement.getAttribute("data-theme"))) !== beforeToastClick;

    /* ── Toggle tema: klik → berubah → bertahan ─────────────────────── */
    await page.evaluate(() => switchView("dashboard"));
    await new Promise((r) => setTimeout(r, 600));

    /* Tunggu sampai tombol tema benar-benar menerima klik di titiknya.
       `networkidle2` tidak menjamin handler sudah terpasang, dan itu pernah
       menghasilkan kesimpulan palsu "toggle rusak". */
    await page.waitForFunction(() => {
        const btn = document.getElementById("themeToggle");
        if (!btn) return false;
        const r = btn.getBoundingClientRect();
        const top = document.elementFromPoint(Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2));
        return top ? (top === btn || btn.contains(top)) : false;
    }, { timeout: 15000 }).catch(() => {});

    /* Diagnostik tepat sebelum klik: kalau klik pertama gagal, kita perlu tahu
       APA yang menghalangi, bukan menebak. */
    report.toggleDiagnostics = await page.evaluate(() => {
        const btn = document.getElementById("themeToggle");
        const r = btn.getBoundingClientRect();
        const cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2);
        const stack = document.elementsFromPoint(cx, cy).map((el) => el.tagName + (el.id ? "#" + el.id : "") + "." + String(el.className || "").slice(0, 24));
        const toasts = [...document.querySelectorAll(".toast.show, .toast.showing")].map((t) => {
            const tr = t.getBoundingClientRect();
            return { id: t.id, top: Math.round(tr.top), bottom: Math.round(tr.bottom), left: Math.round(tr.left) };
        });
        return {
            scrollY: Math.round(window.scrollY),
            btnRect: { top: Math.round(r.top), left: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height) },
            stack: stack.slice(0, 5),
            toastsShowing: toasts,
            themeNow: document.documentElement.getAttribute("data-theme")
        };
    });

    const t0 = await page.evaluate(() => ({ theme: document.documentElement.getAttribute("data-theme"), stored: localStorage.getItem("nexshop-admin-theme") }));
    await page.click("#themeToggle");
    await new Promise((r) => setTimeout(r, 700));
    const t1 = await page.evaluate(() => ({
        theme: document.documentElement.getAttribute("data-theme"),
        stored: localStorage.getItem("nexshop-admin-theme"),
        aria: document.getElementById("themeToggle")?.getAttribute("aria-pressed"),
        bg: getComputedStyle(document.body).backgroundColor
    }));
    await page.reload({ waitUntil: "networkidle2" });
    await new Promise((r) => setTimeout(r, 2600));
    const t2 = await page.evaluate(() => ({ theme: document.documentElement.getAttribute("data-theme"), bg: getComputedStyle(document.body).backgroundColor }));
    report.toggle = { start: t0, afterClick: t1, afterReload: t2, berubah: t0.theme !== t1.theme, bertahan: t2.theme === t1.theme };

    /* ── Ponsel ─────────────────────────────────────────────────────── */
    const mPage = await browser.newPage();
    await mPage.setViewport({ width: 390, height: 844 });

    /* WAJIB: halaman baru tidak mewarisi sessionStorage tab lain. Tanpa
       menyemai token di sini, dashboard langsung dialihkan ke /admin/login
       dan semua pengukuran mobile membaca halaman login — itu yang membuat
       tombol menu tampak 0px dan drawer tampak tidak ada. */
    await mPage.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "domcontentloaded" });
    await mPage.evaluate(() => {
        try {
            sessionStorage.setItem("nexshop-admin-token", "mock-token-local-verify");
            sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
            sessionStorage.setItem("nexshop_admin_last_activity", String(Date.now()));
        } catch { /* ignore */ }
    });
    await mPage.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "networkidle2" });
    await new Promise((r) => setTimeout(r, 2800));

    report.mobile.url = mPage.url();
    report.mobile = {
        overflow: await mPage.evaluate(OVERFLOW),
        menuBtn: await mPage.evaluate(() => {
            const b = document.getElementById("mobileMenuToggle");
            if (!b) return { w: 0, h: 0, exists: false };
            const r = b.getBoundingClientRect();
            return { w: Math.round(r.width), h: Math.round(r.height), exists: true };
        })
    };
    const hasMenuBtn = await mPage.$("#mobileMenuToggle");
    if (hasMenuBtn) await hasMenuBtn.click().catch(() => {});
    await new Promise((r) => setTimeout(r, 700));
    report.mobile.afterOpen = await mPage.evaluate(() => {
        const s = document.getElementById("sidebar");
        if (!s) return null;
        const r = s.getBoundingClientRect();
        return { left: Math.round(r.left), width: Math.round(r.width), onScreen: r.left >= 0, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    await mPage.close();

    /* ── Screenshot + region untuk ukur kontras dari piksel ─────────── */
    for (const theme of ["dark", "light"]) {
        await page.evaluate((t) => {
            document.documentElement.setAttribute("data-theme", t);
            document.documentElement.dataset.theme = t;
            document.documentElement.setAttribute("data-bs-theme", t);
            document.documentElement.classList.toggle("dark", t === "dark");
            localStorage.setItem("nexshop-admin-theme", t);
        }, theme);
        await new Promise((r) => setTimeout(r, 500));
        for (const v of ["dashboard", "products", "aimgmt"]) {
            await page.evaluate((view) => switchView(view), v);
            await new Promise((r) => setTimeout(r, 900));
            await page.evaluate(() => window.scrollTo(0, 0));
            await new Promise((r) => setTimeout(r, 250));
            const regions = await page.evaluate(COLLECT);
            await page.screenshot({ path: path.join(__dirname, `verify-${v}-${theme}.png`), fullPage: true });
            fs.writeFileSync(path.join(__dirname, `verify-regions-${v}-${theme}.json`), JSON.stringify(regions));
        }
    }

    report.consoleErrors = [...new Set(errs)].slice(0, 12);

    await browser.close();
    server.close();

    fs.writeFileSync(path.join(__dirname, "verify-admin.json"), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({
        meta: report.meta,
        kb: report.kb,
        toggle: report.toggle,
        toast: report.toast,
        viewProblems: Object.entries(report.views).filter(([, v]) => !v.visible || v.height === 0 || v.visibleCount !== 1).map(([k, v]) => k + ":" + JSON.stringify(v)).slice(0, 5),
        overflowProblems: Object.entries(report.views).filter(([, v]) => v.overflow.scrollW > v.overflow.clientW || v.overflow.escapees.length).map(([k, v]) => k + " over=" + (v.overflow.scrollW - v.overflow.clientW) + " esc=" + v.overflow.escapees.length),
        mobile: report.mobile,
        consoleErrors: report.consoleErrors
    }, null, 2));
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
