/* Tiru PERSIS langkah pengguna: isi PIN di langkah 3, lalu tekan Bayar.
 *
 * BUG YANG DILAPORKAN
 *   "ini udh masukin pin tp masih gini" + screenshot: pesan merah
 *   "Security PIN Admin wajib diisi untuk memakai saldo deposit Tokcer",
 *   padahal PIN sudah diisi. Field PIN juga TIDAK TERLIHAT di layar.
 *
 * YANG DIUJI
 *   1. Field PIN benar-benar ADA dan TERLIHAT di langkah 3 (tempat tombol
 *      Bayar berada), bukan di langkah 2.
 *   2. PIN yang sudah diketik TIDAK HILANG setelah render ulang yang wajar
 *      (saldo wallet selesai dimuat, promo diterapkan).
 *   3. Centang konfirmasi tidak ikut ter-reset oleh render ulang itu.
 *   4. Menekan Bayar benar-benar mengirim permintaan dengan PIN terisi.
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
    const permintaan = [];

    const server = http.createServer((req, res) => {
        const u = new URL(req.url, "http://localhost");
        if (u.pathname.startsWith("/api/")) {
            const p = u.pathname.replace(/^\/api/, "");
            let body = "";
            req.on("data", (c) => (body += c));
            req.on("end", () => {
                permintaan.push({ jalur: p, body: body.slice(0, 400) });
                if (p === "/topup/direct-tokovoucher") {
                    res.writeHead(201, { "Content-Type": "application/json" });
                    return res.end(JSON.stringify({ message: "diproses", order_id: "TPDIRECT001", payment_method: "tokovoucher_deposit" }));
                }
                const MOCK = {
                    "/users/me": { user: { id: 1, fullname: "Ariel Budi", email: "nexshop.my.id@gmail.com", role: "admin", has_verified_phone: true, phone: "6287792634063" } },
                    "/topup/catalog/games": { items: [{ slug: "mobile-legends", name: "Mobile Legends", logo: null, product_count: 1, min_price: 25000 }], total: 1, has_more: false },
                    "/topup/catalog/group/game/slug/mobile-legends/products": { products: PRODUK, operator: "Mobile Legends", category: "Gaming" },
                    "/topup/products": PRODUK,
                    "/wallet/me": { balance: 0 },
                    "/settings/store": { store_name: "NexShop", contact_whatsapp: "6287792634063" },
                    "/topup/check-nickname": { valid: true, nickname: "Pemain Uji" }
                };
                const hit = Object.keys(MOCK).find((k) => p === k || p.startsWith(k));
                res.writeHead(200, { "Content-Type": "application/json" });
                return res.end(JSON.stringify(hit ? MOCK[hit] : { success: true, data: [], items: [] }));
            });
            return;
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
    let gagal = 0;
    const cek = (nama, benar, detail = "") => { console.log(`  ${benar ? "BENAR" : "SALAH"}  ${nama}${detail ? "  " + detail : ""}`); if (!benar) gagal++; };

    await page.setViewport({ width: 1440, height: 1000 });
    await page.goto(`http://localhost:${PORT}/`, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
        localStorage.setItem("nexshop-public-token", "token-uji");
        localStorage.setItem("nexshop_user", JSON.stringify({ id: 1 }));
        localStorage.setItem("nexshop_cookie_consent", "v1.all");
    });
    await page.goto(`http://localhost:${PORT}/`, { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 2500));

    /* Buka wizard seperti PENGUSAHA: klik produk supaya openGameDetail()
       berjalan dan melepas kelas `hidden` dari #topupDetail. Tanpa langkah
       ini seluruh wizard berukuran 0x0 - dan pengukuran jadi palsu. */
    await page.evaluate(async () => {
        if (typeof refreshCurrentUserProfile === "function") {
            try { await refreshCurrentUserProfile(); } catch { /* ignore */ }
        }
        /* Coba jalur nyata dulu. */
        const kartu = document.querySelector(".game-card, .topup-game-card, [data-game]");
        if (kartu) kartu.click();
        await new Promise((r) => setTimeout(r, 1200));
    });
    await new Promise((r) => setTimeout(r, 1200));

    /* Kalau jalur klik tidak membuka (mis. katalog kosong di harness), buka
       manual persis seperti yang dilakukan openGameDetail. */
    await page.evaluate(() => {
        document.getElementById("topup")?.classList.add("hidden");
        document.getElementById("topupDetail")?.classList.remove("hidden");
    });
    await new Promise((r) => setTimeout(r, 400));

    await page.evaluate(async () => {
        twState.product = { kode_produk: "ML86", nama: "Mobile Legends 86 Diamond", harga_jual: 25000, checkout_contract: { target: { visible: true, required: true }, server_id: { required: false } } };
        twState.userId = "12345678";
        twState.serverId = "";
        twState.needsNominal = false;
        twState.nominal = null;
        twState.promo = null;
        twState.payment = "tokovoucher_deposit";
        twState.vaBank = "bca";
        twState.kategori = "Gaming";
        if (typeof goToTwStep === "function") goToTwStep(2);
    });
    await new Promise((r) => setTimeout(r, 500));
    await page.evaluate(() => { if (typeof goToTwStep === "function") goToTwStep(3); });
    await new Promise((r) => setTimeout(r, 800));

    console.log("════════ 1. FIELD PIN DI LANGKAH 3 ════════");
    const posisi = await page.evaluate(() => {
        const el = document.getElementById("checkoutDirectTvPin");
        if (!el) return { ada: false };
        const r = el.getBoundingClientRect();
        const panel = el.closest(".tw-panel");
        const cs = getComputedStyle(el);
        /* Terlihat berarti: punya ukuran, tidak display:none, dan tidak
           tersembunyi oleh leluhur. */
        const leluhurTersembunyi = (() => {
            let n = el;
            while (n && n !== document.body) {
                if (getComputedStyle(n).display === "none") return true;
                n = n.parentElement;
            }
            return false;
        })();
        return {
            ada: true,
            panel: panel ? panel.dataset.panel : null,
            lebar: Math.round(r.width), tinggi: Math.round(r.height),
            display: cs.display, visibility: cs.visibility,
            terlihat: r.width > 20 && r.height > 10 && !leluhurTersembunyi,
            tombolBayarPanel: document.getElementById("twNextBtn")?.closest(".tw-nav") ? "tw-nav (di luar panel)" : null,
            centangPanel: document.getElementById("twConfirmCheck")?.closest(".tw-panel")?.dataset.panel
        };
    });
    console.log("  ", JSON.stringify(posisi));
    cek("field PIN ada", posisi.ada === true);
    cek("field PIN di panel 3 (panel yang sama dengan centang)", posisi.panel === "3", `panel=${posisi.panel}`);
    cek("field PIN TERLIHAT (bukan 0x0 / display:none)", posisi.terlihat === true, `${posisi.lebar}x${posisi.tinggi} display=${posisi.display}`);

    console.log("\n════════ 2. ISI PIN, LALU RENDER ULANG WAJAR ════════");
    const setelahRender = await page.evaluate(async () => {
        const el = document.getElementById("checkoutDirectTvPin");
        el.value = "999888";
        el.dispatchEvent(new Event("input", { bubbles: true }));

        const centang = document.getElementById("twConfirmCheck");
        centang.checked = true;

        /* Render ulang yang TERJADI SENDIRI saat dipakai: saldo wallet selesai
           dimuat. Ini yang dulu menghapus PIN. */
        if (typeof renderTwSummary === "function") renderTwSummary();
        await new Promise((r) => setTimeout(r, 300));

        const el2 = document.getElementById("checkoutDirectTvPin");
        return {
            pinSetelahRender: el2 ? el2.value : "(field hilang)",
            centangSetelahRender: document.getElementById("twConfirmCheck")?.checked,
            masihTerlihat: el2 ? el2.getBoundingClientRect().height > 10 : false
        };
    });
    console.log("  ", JSON.stringify(setelahRender));
    cek("PIN TIDAK hilang setelah render ulang", setelahRender.pinSetelahRender === "999888", `nilai="${setelahRender.pinSetelahRender}"`);
    cek("centang TIDAK ikut ter-reset", setelahRender.centangSetelahRender === true);
    cek("field PIN masih terlihat", setelahRender.masihTerlihat === true);

    console.log("\n════════ 3. TEKAN BAYAR ════════");
    await page.evaluate(() => {
        const c = document.getElementById("twConfirmCheck");
        if (c) c.checked = true;
        document.getElementById("twNextBtn")?.click();
    });
    await new Promise((r) => setTimeout(r, 2500));

    const keDirect = permintaan.filter((p) => p.jalur === "/topup/direct-tokovoucher");
    const pesanError = await page.evaluate(() => (document.getElementById("twStep3Error")?.textContent || "").trim());

    console.log("  POST /direct-tokovoucher:", keDirect.length);
    console.log("  pesan error di layar   :", pesanError || "(tidak ada)");
    if (keDirect.length) {
        let b = {};
        try { b = JSON.parse(keDirect[0].body); } catch { /* ignore */ }
        console.log("  security_pin terkirim  :", b.security_pin ? "(terisi)" : "(KOSONG)");
        cek("security_pin terisi di permintaan", !!b.security_pin);
    }
    cek("permintaan terkirim ke endpoint yang benar", keDirect.length === 1);
    cek("TIDAK ada pesan 'PIN wajib diisi'", !/PIN wajib diisi/i.test(pesanError), pesanError.slice(0, 80));

    console.log("\n" + (gagal === 0 ? "SEMUA BENAR - PIN tidak lagi hilang" : `${gagal} PEMERIKSAAN GAGAL`));

    await browser.close();
    server.close();
    process.exit(gagal === 0 ? 0 : 1);
})().catch((e) => { console.error(e.stack || e); process.exit(2); });
