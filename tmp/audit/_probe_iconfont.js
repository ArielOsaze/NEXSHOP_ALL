/* Kenapa ikon Bootstrap Icons tidak tergambar?
 *
 * TEMUAN SEMENTARA
 *   document.fonts.check('16px "bootstrap-icons"') = false
 *   document.fonts.check('900 16px "Font Awesome 6 Free"') = true
 *   -> Font Awesome jalan, Bootstrap Icons tidak. Keduanya dari CDN, jadi
 *      bukan "tidak ada internet".
 *
 * YANG DIUJI
 *   1. Apakah stylesheet bootstrap-icons benar-benar masuk ke document.styleSheets?
 *      (kalau tidak: diblokir CSP atau gagal SRI -> tidak ada permintaan font sama sekali)
 *   2. Apakah ada permintaan ke berkas font BI, dan apa hasilnya?
 *   3. Apakah glyph-nya benar-benar kosong saat digambar?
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
    await new Promise((r) => server.listen(PORT, r));

    const browser = await puppeteer.launch({ headless: true, executablePath: chrome, protocolTimeout: 120000, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
    const page = await browser.newPage();

    const log = [];
    page.on("request", (r) => { const u = r.url(); if (/bootstrap-icons|font-awesome|\.woff/i.test(u)) log.push({ t: "req", url: u.slice(0, 120) }); });
    page.on("requestfailed", (r) => { const u = r.url(); if (/bootstrap-icons|font-awesome|\.woff/i.test(u)) log.push({ t: "FAIL", url: u.slice(0, 120), err: r.failure()?.errorText }); });
    page.on("response", (r) => { const u = r.url(); if (/bootstrap-icons|font-awesome|\.woff/i.test(u)) log.push({ t: "res", url: u.slice(0, 120), status: r.status() }); });
    page.on("console", (m) => { const x = m.text(); if (/Content Security|integrity|SRI|font|icon/i.test(x)) log.push({ t: "console", text: x.slice(0, 160) }); });

    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
        sessionStorage.setItem("nexshop-admin-token", "mock");
        sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
        sessionStorage.setItem("nexshop_admin_last_activity", String(Date.now()));
    });
    await page.goto(`http://localhost:${PORT}/admin/dashboard`, { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 3000));

    const out = await page.evaluate(async () => {
        /* Stylesheet mana saja yang benar-benar aktif? */
        const sheets = [...document.styleSheets].map((s) => {
            let ruleCount = null;
            try { ruleCount = s.cssRules.length; } catch { ruleCount = "BLOCKED"; }
            return { href: (s.href || "(inline)").slice(-58), rules: ruleCount };
        });

        /* Cari aturan @font-face untuk kedua keluarga ikon. */
        const faces = [];
        for (const s of document.styleSheets) {
            let rules;
            try { rules = s.cssRules; } catch { continue; }
            for (const r of rules) {
                if (r.constructor.name === "CSSFontFaceRule" || r.type === 5) {
                    const fam = r.style.fontFamily;
                    if (/icon|awesome/i.test(fam)) {
                        faces.push({
                            family: fam,
                            src: (r.style.src || "").slice(0, 90),
                            status: document.fonts.status,
                            loaded: document.fonts.check(`16px ${fam}`)
                        });
                    }
                }
            }
        }

        /* Paksa muat font BI, lalu cek lagi — membedakan "belum diminta"
           dari "diminta tapi gagal". */
        let forced = null;
        try {
            /* document.fonts.load() MENGGANTUNG kalau berkas fontnya tidak
               pernah selesai diunduh. Diberi batas waktu supaya probe tidak
               ikut menggantung, dan hasil "timeout" itu sendiri adalah
               jawabannya: permintaan font tidak pernah selesai. */
            forced = await Promise.race([
                document.fonts.load('16px "bootstrap-icons"').then(() => "selesai:" + document.fonts.check('16px "bootstrap-icons"')),
                new Promise((r) => setTimeout(() => r("TIMEOUT 6s - unduhan font tidak pernah selesai"), 6000))
            ]);
        } catch (e) { forced = "ERR " + e.message; }

        /* Lebar glyph nyata untuk tiga ikon BI yang berbeda. */
        const probe = (cls) => {
            const d = document.createElement("i");
            d.className = cls;
            d.style.position = "absolute";
            d.style.visibility = "hidden";
            d.style.fontSize = "16px";
            document.body.appendChild(d);
            const cs = getComputedStyle(d, "::before");
            const w = d.getBoundingClientRect().width;
            const fam = cs.fontFamily;
            const content = cs.content;
            d.remove();
            return { cls, w: Math.round(w * 100) / 100, family: fam.slice(0, 40), content };
        };

        return {
            sheets,
            faces,
            forcedBootstrapIcons: forced,
            fontStatus: document.fonts.status,
            probes: [probe("bi bi-bell"), probe("bi bi-search"), probe("bi bi-list"), probe("fa-solid fa-moon")],
            biStylesheetPresent: [...document.styleSheets].some((s) => (s.href || "").includes("bootstrap-icons"))
        };
    });

    console.log("=== PERMINTAAN/CDN ===");
    for (const l of log) console.log("  ", JSON.stringify(l));
    console.log("\n=== STYLESHEET ===");
    for (const s of out.sheets) console.log(`  ${String(s.rules).padStart(7)} aturan  ${s.href}`);
    console.log("\n  stylesheet BI hadir:", out.biStylesheetPresent);
    console.log("\n=== @FONT-FACE IKON ===");
    for (const f of out.faces) console.log("  ", JSON.stringify(f));
    console.log("\n=== PROBE GLYPH (lebar 0 = font gagal) ===");
    for (const p of out.probes) console.log(`  ${p.cls.padEnd(20)} w=${String(p.w).padStart(6)}  family=${p.family}  content=${p.content}`);
    console.log("\n  status document.fonts:", out.fontStatus);
    console.log("  setelah document.fonts.load('bootstrap-icons'):", out.forcedBootstrapIcons);

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
