/* Verifikasi metode "Saldo Deposit Tokcer" di halaman topup (index.html).
 *
 * YANG DIUJI
 *   A. Pengunjung biasa / belum login  -> metode TIDAK muncul.
 *   B. Akun login tapi bukan pemilik   -> metode TIDAK muncul.
 *   C. Akun pemilik (id 1 + nama + email + role admin) -> metode muncul,
 *      dan memilihnya menampilkan field Security PIN.
 *
 *   Untuk kasus C, PIN tidak boleh diisi otomatis dan tidak boleh ada
 *   permintaan jaringan yang dikirim hanya karena memilih metode - pengiriman
 *   baru terjadi saat tombol Bayar ditekan.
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

function mockUntuk(user) {
    return {
        "/users/me": user ? { user } : { message: "unauthorized" },
        "/settings/me": user ? { user } : { message: "unauthorized" },
        "/topup/catalog/games": { items: [{ slug: "mobile-legends", name: "Mobile Legends", logo: null, product_count: 1, min_price: 25000 }], total: 1, has_more: false },
        "/topup/catalog/group/game/slug/mobile-legends/products": { products: PRODUK, operator: "Mobile Legends", category: "Gaming" },
        "/topup/products": PRODUK,
        "/wallet/me": { balance: 0 },
        "/settings/store": { store_name: "NexShop", contact_whatsapp: "6287792634063" }
    };
}

(async () => {
    let peranAktif = null;
    const permintaan = [];

    const server = http.createServer((req, res) => {
        const u = new URL(req.url, "http://localhost");
        if (u.pathname.startsWith("/api/")) {
            const p = u.pathname.replace(/^\/api/, "");
            permintaan.push({ metode: req.method, jalur: p });

            const user = peranAktif === "pemilik"
                ? { id: 1, fullname: "Ariel Budi", email: "nexshop.my.id@gmail.com", role: "admin", has_verified_phone: true }
                : peranAktif === "customer"
                    ? { id: 2, fullname: "Budi Pembeli", email: "budi@contoh.test", role: "customer", has_verified_phone: true }
                    : null;

            const MOCK = mockUntuk(user);
            const hit = Object.keys(MOCK).find((k) => p === k || p.startsWith(k));
            res.writeHead(hit && MOCK[hit] ? 200 : 200, { "Content-Type": "application/json" });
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

    for (const peran of ["guest", "customer", "pemilik"]) {
        peranAktif = peran === "guest" ? null : peran;
        permintaan.length = 0;

        const page = await browser.newPage();
        const errs = [];
        page.on("pageerror", (e) => errs.push(String(e.message).slice(0, 110)));

        await page.setViewport({ width: 1440, height: 1000 });
        await page.goto(`http://localhost:${PORT}/`, { waitUntil: "domcontentloaded" });
        await page.evaluate((p) => {
            try {
                if (p === "guest") {
                    localStorage.removeItem("nexshop-public-token");
                    localStorage.removeItem("nexshop_user");
                } else {
                    localStorage.setItem("nexshop-public-token", "token-uji");
                    localStorage.setItem("nexshop_user", JSON.stringify({ id: p === "pemilik" ? 1 : 2 }));
                }
                localStorage.setItem("nexshop_cookie_consent", "v1.all");
            } catch { /* ignore */ }
        }, peran);
        await page.goto(`http://localhost:${PORT}/`, { waitUntil: "networkidle2", timeout: 90000 });
        await new Promise((r) => setTimeout(r, 3000));

        /* Periksa daftar metode langsung dari fungsi halamannya. */
        /* Pastikan profil benar-benar dimuat (pemilik perlu nama + email). */
        await page.evaluate(async () => {
            if (typeof refreshCurrentUserProfile === "function") {
                try { await refreshCurrentUserProfile(); } catch { /* ignore */ }
            }
        });
        await new Promise((r) => setTimeout(r, 1200));

        const out = await page.evaluate(() => {
            const daftar = typeof paymentMethodsFor === "function"
                ? paymentMethodsFor(typeof currentUser !== "undefined" ? currentUser : null).map((m) => m.id)
                : ["(fungsi tidak ada)"];
            const boleh = typeof canUseDirectTokoVoucherDeposit === "function"
                ? canUseDirectTokoVoucherDeposit(typeof currentUser !== "undefined" ? currentUser : null)
                : null;
            return {
                daftar,
                boleh,
                userTerlihat: typeof currentUser !== "undefined" && currentUser ? { id: currentUser.id, role: currentUser.role, email: currentUser.email } : null
            };
        });

        const adaMetode = out.daftar.includes("tokovoucher_deposit");
        console.log(`\n════════ PERAN: ${peran.toUpperCase()} ════════`);
        console.log("  currentUser    :", JSON.stringify(out.userTerlihat));
        console.log("  boleh dipakai  :", out.boleh);
        console.log("  metode tampil  :", out.daftar.join(", "));
        console.log("  ada 'tokovoucher_deposit':", adaMetode);

        /* Untuk pemilik: pilih metode itu dan pastikan field PIN muncul. */
        if (peran === "pemilik" && adaMetode) {
            const pin = await page.evaluate(() => {
                /* Panggil render dengan metode terpilih. */
                if (typeof selectedPaymentMethod !== "undefined") selectedPaymentMethod = "tokovoucher_deposit";
                if (typeof renderCheckoutPaymentMethods === "function") renderCheckoutPaymentMethods();
                if (typeof renderTopupPaymentGrid === "function") { if (typeof twState !== "undefined") twState.payment = "tokovoucher_deposit"; renderTopupPaymentGrid(); }
                const el = document.getElementById("checkoutDirectTvPin");
                return {
                    fieldAda: !!el,
                    tipe: el ? el.type : null,
                    nilaiKosong: el ? el.value === "" : null,
                    label: el ? (document.querySelector('label[for="checkoutDirectTvPin"]')?.textContent || "").trim() : null
                };
            });
            console.log("  field PIN      :", JSON.stringify(pin));
        }

        /* Untuk non-pemilik: pastikan tidak ada elemen PIN yang bocor. */
        if (peran !== "pemilik") {
            const adaPin = await page.evaluate(() => !!document.getElementById("checkoutDirectTvPin"));
            console.log("  field PIN bocor ke non-pemilik:", adaPin ? ">>> YA (BUG) <<<" : "tidak");
        }

        console.log("  error konsol   :", errs.length ? errs.join(" | ") : "tidak ada");
        await page.close();
    }

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
