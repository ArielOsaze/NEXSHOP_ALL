"use strict";
/**
 * Fixture statis untuk QA visual Portal Reseller.
 * Menyajikan berkas frontend apa adanya dan menjawab endpoint portal dengan
 * bentuk respons yang SAMA seperti resellerController (overview, tiers,
 * settings/store, 2fa, orders). Tidak ada mutasi, tidak ada kredensial.
 */
const fs = require("fs");
const http = require("http");
const path = require("path");

const FRONTEND = path.join(__dirname, "..", "nexshop-frontend");
const MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".webp": "image/webp",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
    ".json": "application/json"
};

const daily = Array.from({ length: 7 }, (_, i) => ({
    date: `${11 + i} Okt`,
    full_date: `2026-10-${String(11 + i).padStart(2, "0")}`,
    count: [4, 7, 3, 9, 6, 11, 8][i],
    amount: [240000, 415000, 180000, 620000, 355000, 780000, 505000][i]
}));

const overview = {
    user: {
        id: "fixture-user",
        email: "mitra@nexshop.test",
        fullname: "Ariel Osaze Koinda Budi",
        phone: "081200000000",
        member_code: "NSX-MTRA-0042",
        balance: 1284500,
        reseller_status: "approved",
        reseller_tier: { code: "gold", name: "Gold", discount_percent: 4 },
        reseller_since: "2026-03-04T00:00:00.000Z"
    },
    metrics: {
        today: { count: 8, amount: 505000 },
        yesterday: { count: 11, amount: 780000 },
        this_month: { count: 96, amount: 7412000 },
        last_month: { count: 88, amount: 6890000 },
        daily_chart: daily
    },
    news: [],
    security_indicator: {
        two_factor: true,
        two_factor_available: true,
        ip_whitelist_active: true,
        webhook_configured: true,
        api_key_active: true
    },
    api_credentials: {
        api_key: "NSX-LIVE-FIXTURE-KEY",
        masked_secret: "••••••••••••••••",
        ip_whitelist: "103.20.14.8",
        webhook_url: "https://mitra.example.com/webhook",
        webhook_secret: "••••••••",
        is_active: true,
        total_requests: 1842,
        last_used_at: "2026-10-17T15:20:00.000Z",
        created_at: "2026-03-10T00:00:00.000Z"
    }
};

const orders = {
    orders: [
        { id: "NSX-91F2A0", created_at: "2026-10-17T14:02:00.000Z", product_name: "Mobile Legends 86 Diamond", target: "8123 4567 8901", amount: 22000, status: "sukses" },
        { id: "NSX-91F19C", created_at: "2026-10-17T12:41:00.000Z", product_name: "Free Fire 140 Diamond", target: "9988 1122 3344", amount: 19000, status: "sukses" },
        { id: "NSX-91F0B4", created_at: "2026-10-16T19:15:00.000Z", product_name: "Token PLN 50.000", target: "32100987654", amount: 52500, status: "pending" }
    ],
    meta: { total: 3, page: 1, pages: 1, limit: 20 }
};

const mutations = {
    mutations: [
        { id: 157748, created_at: "2026-10-17T12:36:00.000Z", type: "deposit", description: "Deposit saldo via BRI Virtual Account", amount: 1083000, balance_after: 1284500 },
        { id: 157746, created_at: "2026-10-17T11:52:00.000Z", type: "deposit", description: "Deposit saldo via BRI Virtual Account", amount: 2000000, balance_after: 201500 },
        { id: 157731, created_at: "2026-10-16T05:19:00.000Z", type: "deposit", description: "Deposit saldo via QRIS", amount: 500000, balance_after: 780500 },
        { id: 157718, created_at: "2026-10-14T23:31:00.000Z", type: "deposit", description: "Deposit saldo via BCA Virtual Account", amount: 5000000, balance_after: 5800000 },
        { id: 157702, created_at: "2026-10-12T02:10:00.000Z", type: "deposit", status: "pending", description: "Deposit saldo via QRIS", amount: 250000, balance_after: 250000 },
        { id: 157690, created_at: "2026-10-09T09:44:00.000Z", type: "deposit", description: "Deposit saldo via Mandiri Virtual Account", amount: 2200000, balance_after: 2450000 },
        { id: 157677, created_at: "2026-09-28T04:09:00.000Z", type: "deposit", description: "Deposit saldo via QRIS", amount: 750000, balance_after: 800000 },
        { id: 2, created_at: "2026-10-16T16:22:00.000Z", type: "debit", description: "Pesanan NSX-91F0B4", amount: -52500, balance_after: 784500 }
    ],
    meta: { total: 8 }
};

function json(res, status, body) {
    const payload = JSON.stringify(body);
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(payload);
}

// Katalog contoh untuk QA tata letak halaman Produk. Bentuk responsnya
// mengikuti resellerController (/reseller/portal/products).
const katalog = (() => {
    const operator = [
        { nama: "Free Fire", kategori: "Topup Game", kode: "FF", harga: [844, 1694, 1909, 3200, 6400, 12800] },
        { nama: "Mobile Legends", kategori: "Topup Game", kode: "ML", harga: [1500, 2900, 5800, 11500] },
        { nama: "PUBG Mobile", kategori: "Topup Game", kode: "PUBG", harga: [1700, 3400, 6800] },
        { nama: "Genshin Impact", kategori: "Voucher Game", kode: "GI", harga: [1600, 3200, 9600] },
        { nama: "Telkomsel", kategori: "Pulsa", kode: "TSEL", harga: [5600, 10600, 20600] },
        { nama: "PLN", kategori: "PLN", kode: "PLN", harga: [52500, 102500] },
    ];
    // Operator tambahan supaya daftar di panel kiri cukup panjang untuk
    // menguji perilaku gulir (produksi memuat ratusan operator).
    const kategoriTambahan = ["Topup Game", "Voucher Game", "Pulsa", "Paket Data", "E-Wallet", "Hiburan"];
    for (let i = 1; i <= 44; i++) {
        const kategori = kategoriTambahan[i % kategoriTambahan.length];
        operator.push({
            nama: `Operator Uji ${String(i).padStart(2, "0")}`,
            kategori,
            kode: `OP${String(i).padStart(2, "0")}`,
            harga: [1000 + i * 10, 2500 + i * 10, 5000 + i * 10, 10000 + i * 10]
        });
    }
    const daftar = [];
    operator.forEach((op) => {
        daftar.push({
            kode_produk: `CEK${op.kode}`,
            nama: `Cek ID ${op.nama}`,
            operator: op.nama,
            kategori: op.kategori,
            harga_normal: 100,
            harga_modal_reseller: 5,
            diskon_persen: 0,
            status: "tersedia"
        });
        op.harga.forEach((harga, i) => {
            daftar.push({
                kode_produk: `${op.kode}${(i + 1) * 5}`,
                nama: `${(i + 1) * 5} Diamond ${op.nama}`,
                operator: op.nama,
                kategori: op.kategori,
                harga_normal: Math.round(harga / 0.86),
                harga_modal_reseller: harga,
                diskon_persen: 4,
                status: "tersedia"
            });
        });
    });
    return daftar;
})();

function apiFor(pathname) {
    if (pathname === "/api/reseller/portal/products") {
        return { products: katalog, total_products: katalog.length, catalog_total_products: katalog.length, has_more: false };
    }
    if (pathname === "/api/reseller/portal/overview") return overview;
    if (pathname === "/api/reseller/tiers") return [
        { code: "silver", name: "Silver", discount_percent: 2, min_monthly: 0, description: "Tingkat awal untuk mitra baru." },
        { code: "gold", name: "Gold", discount_percent: 4, min_monthly: 50000000, description: "Untuk mitra dengan volume stabil." },
        { code: "platinum", name: "Platinum", discount_percent: 5, min_monthly: 100000000, description: "Volume tinggi, prioritas dukungan." }
    ];
    if (pathname === "/api/settings/store") return { store_name: "NexShop", support_whatsapp: "6281234567890", maintenance: false };
    if (pathname === "/api/reseller/portal/2fa/status") return { enabled: true, available: true };
    if (pathname === "/api/reseller/portal/orders") return orders;
    if (pathname === "/api/wallet/mutations") return mutations;
    if (pathname.startsWith("/api/news")) return { articles: [], items: [], data: [] };
    if (pathname === "/api/notifications") return { notifications: [], unread: 0 };
    return null;
}

function startPortalFixture({ port = 0 } = {}) {
    const requests = [];
    const unknown = [];
    const server = http.createServer((req, res) => {
        const url = new URL(req.url, `http://${req.headers.host || "127.0.0.1"}`);
        if (url.pathname.startsWith("/api/")) {
            requests.push({ method: req.method, path: url.pathname });
            const body = apiFor(url.pathname);
            if (body === null) { unknown.push(url.pathname); return json(res, 200, { items: [], data: [] }); }
            return json(res, 200, body);
        }
        let rel = decodeURIComponent(url.pathname).replace(/^\/+/, "");
        if (rel === "" || rel === "portal-reseller") rel = "portal-reseller.html";
        if (rel === "docs-reseller") rel = "docs-reseller.html";
        const file = path.resolve(FRONTEND, rel);
        if (!file.startsWith(FRONTEND) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
            res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
            return res.end(`Fixture file not found: ${url.pathname}`);
        }
        res.writeHead(200, { "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store" });
        res.end(fs.readFileSync(file));
    });
    return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, "127.0.0.1", () => resolve({ server, base: `http://127.0.0.1:${server.address().port}`, requests, unknown, overview, orders }));
    });
}

module.exports = { startPortalFixture };
