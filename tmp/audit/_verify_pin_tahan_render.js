/* UJI KETAHANAN: PIN harus bertahan terhadap render ulang yang terjadi sendiri.
 *
 * INI BUG YANG DILAPORKAN
 *   "ini udh masukin pin tp masih gini" - pembeli mengisi PIN, lalu muncul
 *   "Security PIN Admin wajib diisi". Artinya PIN-nya HILANG antara diisi dan
 *   ditekan Bayar.
 *
 * PENYEBAB YANG SUDAH DITEMUKAN
 *   `renderTwSummary()` mengganti seluruh isi #twSummary - dan field PIN ada di
 *   dalamnya. Fungsi itu dipanggil BUKAN hanya saat masuk langkah 3, tapi juga:
 *     - setiap kali saldo wallet selesai dimuat (fetchUserWallet, L6100)
 *     - setiap kali kode promo diterapkan
 *   Jadi: isi PIN -> saldo selesai dimuat -> render -> PIN hilang -> Bayar
 *   menolak.
 *
 * YANG DIUJI DI SINI
 *   Semua pemicu render ulang yang nyata terjadi, satu per satu, sambil
 *   memeriksa PIN masih ada:
 *     1. renderTwSummary() biasa
 *     2. renderTwSummary() berkali-kali
 *     3. renderTopupPaymentGrid()
 *     4. keduanya berurutan (meniru fetchUserWallet L6099-6104)
 *     5. PIN tetap terkirim setelah semua itu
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
                    return res.end(JSON.stringify({ order_id: "TPDIRECT001", payment_method: "tokovoucher_deposit" }));
                }
                const MOCK = {
                    "/users/me": { user: { id: 1, fullname: "Ariel Budi", email: "nexshop.my.id@gmail.com", role: "admin", has_verified_phone: true, phone: "6287792634063" } },
                    "/topup/catalog/games": { items: [{ slug: "mobile-legends", name: "Mobile Legends", logo: null, product_count: 1, min_price: 25000 }], total: 1, has_more: false },
                    "/topup/catalog/group/game/slug/mobile-legends/products": { products: PRODUK, operator: "Mobile Legends", category: "Gaming" },
                    "/topup/products": PRODUK,
                    "/wallet/me": { wallet: { balance: 150000 } },
                    "/settings/store": { store_name: "NexShop", contact_whatsapp: "6287792634063" }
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

    /* Buka wizard + siapkan state + masuk langkah 3. */
    await page.evaluate(async () => {
        if (typeof refreshCurrentUserProfile === "function") { try { await refreshCurrentUserProfile(); } catch { } }
    });
    await page.evaluate(() => {
        document.getElementById("topup")?.classList.add("hidden");
        document.getElementById("topupDetail")?.classList.remove("hidden");
    });
    await page.evaluate(() => {
        twState.product = { kode_produk: "ML86", nama: "ML 86", harga_jual: 25000, checkout_contract: { target: { visible: true, required: true }, server_id: { required: false } } };
        twState.userId = "12345678"; twState.serverId = ""; twState.needsNominal = false;
        twState.promo = null; twState.payment = "tokovoucher_deposit"; twState.kategori = "Gaming";
        goToTwStep(2);
    });
    await new Promise((r) => setTimeout(r, 500));
    await page.evaluate(() => goToTwStep(3));
    await new Promise((r) => setTimeout(r, 900));

    /* Isi PIN + centang, lalu jalankan SEMUA pemicu render ulang. */
    const hasil = await page.evaluate(async () => {
        const pin = () => document.getElementById("checkoutDirectTvPin");
        const jejak = [];

        const el = pin();
        if (!el) return { error: "field PIN tidak ada di langkah 3" };
        el.value = "999888";
        el.dispatchEvent(new Event("input", { bubbles: true }));
        document.getElementById("twConfirmCheck").checked = true;
        jejak.push({ tahap: "setelah isi PIN", pin: el.value, centang: document.getElementById("twConfirmCheck").checked });

        /* 1. renderTwSummary sekali (tanpa opsi) */
        renderTwSummary();
        await new Promise((r) => setTimeout(r, 250));
        jejak.push({ tahap: "renderTwSummary()", pin: pin()?.value, centang: document.getElementById("twConfirmCheck").checked });

        /* 2. berkali-kali */
        for (let i = 0; i < 3; i++) { renderTwSummary(); await new Promise((r) => setTimeout(r, 120)); }
        jejak.push({ tahap: "renderTwSummary() x3", pin: pin()?.value, centang: document.getElementById("twConfirmCheck").checked });

        /* 3. renderTopupPaymentGrid (dipanggil saat pindah langkah) */
        renderTopupPaymentGrid();
        await new Promise((r) => setTimeout(r, 250));
        jejak.push({ tahap: "renderTopupPaymentGrid()", pin: pin()?.value, centang: document.getElementById("twConfirmCheck").checked });

        /* 4. keduanya berurutan - persis fetchUserWallet L6099-6104 */
        renderTwSummary();
        renderTopupPaymentGrid();
        await new Promise((r) => setTimeout(r, 300));
        jejak.push({ tahap: "keduanya (seperti fetchUserWallet)", pin: pin()?.value, centang: document.getElementById("twConfirmCheck").checked });

        /* 5. fetchUserWallet sungguhan kalau ada */
        if (typeof fetchUserWallet === "function") {
            try { await fetchUserWallet(); } catch { }
            await new Promise((r) => setTimeout(r, 1500));
            jejak.push({ tahap: "fetchUserWallet() nyata", pin: pin()?.value, centang: document.getElementById("twConfirmCheck").checked });
        }

        return { jejak, pinAkhir: pin()?.value, terlihat: pin() ? pin().getBoundingClientRect().height > 10 : false };
    });

    if (hasil.error) { console.log("  " + hasil.error); gagal++; }
    else {
        console.log("════════ JEJAK PIN SETIAP RENDER ULANG ════════");
        for (const j of hasil.jejak) {
            console.log(`  ${String(j.tahap).padEnd(34)} pin=${JSON.stringify(j.pin)} centang=${j.centang}`);
        }
        console.log("");
        cek("PIN bertahan di SEMUA render ulang", hasil.jejak.every((j) => j.pin === "999888"));
        cek("centang bertahan di SEMUA render ulang", hasil.jejak.every((j) => j.centang === true));
        cek("field PIN masih terlihat di akhir", hasil.terlihat === true);
    }

    console.log("\n════════ TEKAN BAYAR SETELAH SEMUA ITU ════════");
    await page.evaluate(() => {
        const c = document.getElementById("twConfirmCheck");
        if (c) c.checked = true;
        document.getElementById("twNextBtn")?.click();
    });
    await new Promise((r) => setTimeout(r, 2500));

    const keDirect = permintaan.filter((p) => p.jalur === "/topup/direct-tokovoucher");
    const pesan = await page.evaluate(() => (document.getElementById("twStep3Error")?.textContent || "").trim());
    console.log("  POST /direct-tokovoucher:", keDirect.length);
    console.log("  pesan error di layar   :", pesan || "(tidak ada)");
    if (keDirect.length) {
        let b = {};
        try { b = JSON.parse(keDirect[0].body); } catch { }
        cek("security_pin masih terisi", !!b.security_pin);
    }
    cek("permintaan terkirim", keDirect.length === 1);
    cek("TIDAK ada 'PIN wajib diisi'", !/PIN wajib diisi/i.test(pesan));

    console.log("\n" + (gagal === 0 ? "SEMUA BENAR - PIN tahan terhadap semua render ulang" : `${gagal} PEMERIKSAAN GAGAL`));

    await browser.close();
    server.close();
    process.exit(gagal === 0 ? 0 : 1);
})().catch((e) => { console.error(e.stack || e); process.exit(2); });
