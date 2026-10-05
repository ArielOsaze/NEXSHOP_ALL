/* Kenapa field PIN berukuran 0x0 walau panel 3 aktif?
 *
 * FAKTA
 *   - Field ADA di DOM, di panel 3 (panel yang benar).
 *   - display: inline-block, visibility: visible.
 *   - Tapi getBoundingClientRect() = 0x0, dan tidak ada leluhur display:none.
 *
 * KEMUNGKINAN
 *   a. Kelas Tailwind (w-full, px-3, ...) tidak ter-render -> lebar 0
 *   b. Induknya berukuran 0 (mis. #twSummary kosong atau display:contents)
 *   c. Ada CSS lain yang menimpa
 *
 * Skrip ini memeriksa rantai leluhur satu per satu, plus apakah Tailwind
 * benar-benar dimuat.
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
    "script-src 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://challenges.cloudflare.com",
    "script-src-attr 'none'",
    "style-src-elem 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com 'unsafe-inline'",
    "style-src-attr 'none'",
    "font-src 'self' data: https://cdn.jsdelivr.net https://cdnjs.cloudflare.com",
    "img-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'"
].join("; ");

const PRODUK = [{
    id: 1, kode_produk: "ML86", nama: "Mobile Legends 86 Diamond", kategori: "Gaming",
    harga_jual: 25000, butuh_server_id: false, target_kind: "player_id",
    order_category: "game", operator_logo: null, item_icon: null, sort_order: 0,
    checkout_contract: { version: "tokovoucher-v1", target: { visible: true, required: true }, server_id: { required: false } }
}];

(async () => {
    const server = http.createServer((req, res) => {
        const u = new URL(req.url, "http://localhost");
        if (u.pathname.startsWith("/api/")) {
            const p = u.pathname.replace(/^\/api/, "");
            const MOCK = {
                "/users/me": { user: { id: 1, fullname: "Ariel Budi", email: "nexshop.my.id@gmail.com", role: "admin", has_verified_phone: true, phone: "6287792634063" } },
                "/topup/catalog/games": { items: [{ slug: "mobile-legends", name: "Mobile Legends", logo: null, product_count: 1, min_price: 25000 }], total: 1, has_more: false },
                "/topup/catalog/group/game/slug/mobile-legends/products": { products: PRODUK, operator: "Mobile Legends", category: "Gaming" },
                "/topup/products": PRODUK, "/wallet/me": { balance: 0 },
                "/settings/store": { store_name: "NexShop", contact_whatsapp: "6287792634063" }
            };
            const hit = Object.keys(MOCK).find((k) => p === k || p.startsWith(k));
            res.writeHead(200, { "Content-Type": "application/json" });
            return res.end(JSON.stringify(hit ? MOCK[hit] : { success: true, data: [], items: [] }));
        }
        let f = decodeURIComponent(u.pathname);
        if (f === "/" || f === "") f = "/index.html";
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
    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto(`http://localhost:${PORT}/`, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
        localStorage.setItem("nexshop-public-token", "token-uji");
        localStorage.setItem("nexshop_user", JSON.stringify({ id: 1 }));
        localStorage.setItem("nexshop_cookie_consent", "v1.all");
    });
    await page.goto(`http://localhost:${PORT}/`, { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 2500));

    await page.evaluate(async () => {
        if (typeof refreshCurrentUserProfile === "function") { try { await refreshCurrentUserProfile(); } catch { } }
        twState.product = { kode_produk: "ML86", nama: "ML 86", harga_jual: 25000, checkout_contract: { target: { visible: true, required: true }, server_id: { required: false } } };
        twState.userId = "12345678"; twState.serverId = ""; twState.needsNominal = false;
        twState.promo = null; twState.payment = "tokovoucher_deposit"; twState.kategori = "Gaming";
        if (typeof goToTwStep === "function") goToTwStep(2);
    });
    await new Promise((r) => setTimeout(r, 500));
    await page.evaluate(() => { if (typeof goToTwStep === "function") goToTwStep(3); });
    await new Promise((r) => setTimeout(r, 1000));

    const out = await page.evaluate(() => {
        const el = document.getElementById("checkoutDirectTvPin");

        /* Rantai leluhur: siapa yang berukuran 0? */
        const rantai = [];
        let n = el;
        while (n && n !== document.documentElement) {
            const r = n.getBoundingClientRect();
            const cs = getComputedStyle(n);
            rantai.push({
                tag: n.tagName,
                id: n.id || "",
                cls: String(n.className || "").slice(0, 46),
                w: Math.round(r.width), h: Math.round(r.height),
                display: cs.display, visibility: cs.visibility,
                overflow: cs.overflow
            });
            n = n.parentElement;
        }

        /* Apakah Tailwind dimuat? */
        const tailwindAda = [...document.styleSheets].some((s) => (s.href || "").includes("tailwind"));
        /* Apakah kelas w-full benar-benar punya aturan? */
        let wFullRule = null;
        for (const s of document.styleSheets) {
            let rules;
            try { rules = s.cssRules; } catch { continue; }
            for (const r of rules) {
                if (r.selectorText && /\.w-full\b/.test(r.selectorText)) { wFullRule = r.cssText.slice(0, 90); break; }
            }
            if (wFullRule) break;
        }

        /* Apakah #twSummary berisi field PIN di HTML-nya? */
        const sum = document.getElementById("twSummary");
        const htmlSummary = sum ? sum.innerHTML.slice(0, 400) : "(tidak ada)";

        return {
            rantai,
            tailwindAda,
            wFullRule,
            htmlSummary,
            panel3Tampil: (() => {
                const p3 = document.querySelector('.tw-panel[data-panel="3"]');
                return p3 ? !p3.classList.contains("hidden") : null;
            })(),
            panel3Ukuran: (() => {
                const p3 = document.querySelector('.tw-panel[data-panel="3"]');
                if (!p3) return null;
                const r = p3.getBoundingClientRect();
                return `${Math.round(r.width)}x${Math.round(r.height)}`;
            })()
        };
    });

    console.log("════════ PANEL 3 TAMPIL? ════════");
    console.log("  panel3Tampil:", out.panel3Tampil, "| ukuran:", out.panel3Ukuran);

    console.log("\n════════ TAILWIND ════════");
    console.log("  tailwind dimuat:", out.tailwindAda);
    console.log("  aturan .w-full :", out.wFullRule || "(TIDAK ADA)");

    console.log("\n════════ RANTAI LELUHUR (dari field PIN ke atas) ════════");
    for (const r of out.rantai) {
        console.log(`  ${String(r.w).padStart(5)}x${String(r.h).padEnd(5)} ${r.tag.padEnd(7)} ${r.id.padEnd(16)} ${r.cls.padEnd(46)} display=${r.display}`);
    }

    console.log("\n════════ ISI #twSummary (300 char) ════════");
    console.log("  " + out.htmlSummary.replace(/\s+/g, " ").slice(0, 300));

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
