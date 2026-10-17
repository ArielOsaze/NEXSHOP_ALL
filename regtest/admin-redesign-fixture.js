"use strict";

const fs = require("fs");
const http = require("http");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const FRONTEND = path.join(ROOT, "nexshop-frontend");

const sample = {
    admin: { id: "fixture-admin", fullname: "Alya Operator", email: "alya@nexshop.test", role: "admin" },
    staff: { id: "fixture-staff", fullname: "Raka Staff", email: "raka@nexshop.test", role: "staff" },
    products: [
        // Nama field harus `is_flash_sale`, bukan `flash_sale`.
        // Seluruh aplikasi memakai `is_flash_sale`: productController.js
        // (create + update), statsController.js (select), dashboard.js
        // (badge tabel, kartu "Produk Flash Sale", filter, form edit) dan
        // script.js storefront (isFlashSaleActive). Fixture yang memakai
        // `flash_sale` membuat kartu metrik selalu tampil 0, sehingga test
        // layout "lulus" sambil menyembunyikan metrik yang rusak.
        { id: 1, name: "Voucher Game 100", category: "Voucher Game", price: 25000, sold: 184, is_flash_sale: false, image: "" },
        { id: 2, name: "Langganan Digital", category: "Digital", price: 49000, sold: 76, is_flash_sale: true, image: "" },
        { id: 3, name: "Gift Card Nusantara", category: "Gift Card", price: 100000, sold: 31, is_flash_sale: false, image: "" }
    ],
    notifications: [
        { id: 1, type: "order", message: "Pesanan NSX-2409 selesai diproses", is_read: false, created_at: "2026-09-27T08:00:00.000Z" },
        { id: 2, type: "info", message: "Sinkronisasi katalog selesai", is_read: true, created_at: "2026-09-27T07:40:00.000Z" }
    ]
};

function json(res, status, body) {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify(body));
}

function fixtureFor(url, method, role) {
    const pathname = url.pathname.replace(/^\/api/, "");
    if (method !== "GET") {
        return { status: 409, body: { success: false, code: "FIXTURE_MUTATION_BLOCKED", message: `Fixture mencatat tetapi tidak menjalankan ${method} ${pathname}` } };
    }
    // Response contracts: musicController, ratingController, topupController and newsArticleController.
    if (pathname === "/promo") return { status: 200, body: [] };
    if (pathname === "/topup/catalog/games") return { status: 200, body: { groups: [], total: 0, page: 1, totalPages: 0 } };
    if (pathname === "/ratings/public/testimonials") return { status: 200, body: [] };
    if (pathname === "/music/public") return { status: 200, body: { enabled: false, tracks: [] } };
    if (pathname === "/music/admin") return { status: 200, body: { musicList: [], enabled: false } };
    if (pathname === "/topup/admin/products/history-status") return { status: 200, body: { canUndo: false, canRedo: false } };
    if (pathname === "/settings/me") return { status: 200, body: role === "staff" ? sample.staff : sample.admin };
    if (pathname === "/settings/security-pin") return { status: 200, body: { configured: true } };
    if (pathname === "/products") return { status: 200, body: sample.products };
    if (pathname === "/notifications") return { status: 200, body: { notifications: sample.notifications, unreadCount: 1 } };
    if (pathname === "/admin/stats/system-health") return { status: 200, body: { status: "online", memory: { heap_used_mb: 86 }, node_version: "v22 fixture", uptime_seconds: 5520 } };
    if (pathname === "/admin/stats/overview") return { status: 200, body: { total_revenue: 18450000, revenue_regular: 6250000, revenue_topup: 12200000, total_paid_orders: 219, total_orders: 231, top_products: [], top_topup_categories: [], revenue_chart: [] } };
    if (pathname === "/orders") return { status: 200, body: [{ id: "NSX-2409", customer: { name: "Dimas", email: "dimas@example.test" }, total: 125000, status: "paid", created_at: "2026-09-27T07:30:00.000Z", items: [] }] };
    if (pathname === "/promo/all" || pathname === "/marketplace-promos/all" || pathname === "/promo-codes") return { status: 200, body: [] };
    if (pathname === "/admin/approvals") return { status: 200, body: { requests: [] } };
    // Dipakai dashboard untuk memutuskan apakah panel Test Order tampil.
    // Bentuk jawaban disalin dari orderController.testOrderAccess:
    // { allowed, mode, owner_emails_configured }.
    if (pathname === "/orders/test/access") return { status: 200, body: { allowed: true, mode: "test", owner_emails_configured: true } };
    if (pathname === "/ratings/admin/summary") return { status: 200, body: { total: 0, average: 0, positive_percentage: 0, today_count: 0, distribution: {} } };
    if (pathname.startsWith("/ratings/admin/custom")) return { status: 200, body: [] };
    if (pathname.startsWith("/ratings/admin")) return { status: 200, body: { ratings: [], meta: { total: 0, page: 1, pages: 1 } } };
    if (pathname.startsWith("/auth/admin/login-activity")) return { status: 200, body: { rows: [], meta: { total: 0, page: 1, pages: 1 } } };
    if (pathname === "/settings/store") return { status: 200, body: { store_name: "NexShop", store_tagline: "Top up aman dan cepat" } };
    if (pathname === "/settings/wa-api/status") return { status: 200, body: { connected: false, status: "disconnected" } };
    if (pathname === "/wa-marketing/campaigns") return { status: 200, body: { campaigns: [] } };
    if (pathname === "/wa-marketing/contacts") return { status: 200, body: { contacts: [] } };
    if (pathname === "/topup/admin/balance") return { status: 200, body: { data: { saldo: 750000 } } };
    if (pathname === "/topup/admin/sync-status") return { status: 200, body: { running: false, last_sync_at: "2026-09-27T07:00:00.000Z" } };
    // Bentuk balasan HARUS sama dengan yang dibaca catalogSync.js baris
    // 164-177: data.current.{total,active,inactive,foreign} dan
    // data.sync.{completed_at,products_found,products_added,products_updated,products_skipped_foreign}.
    //
    // Angkanya sengaja BESAR seperti data nyata pemilik toko (5.675 produk,
    // 11.583 ditarik, 10.973 update). Angka kecil menyembunyikan masalah tata
    // letak: kalau isinya cuma "2", panel tidak akan pernah meluber.
    if (pathname === "/topup/admin/catalog-summary") return {
        status: 200,
        body: {
            current: { total: 5675, active: 2499, inactive: 1647, foreign: 1529 },
            sync: {
                completed_at: "2026-10-09T01:12:05.000Z",
                products_found: 11583,
                products_added: 0,
                products_updated: 10973,
                products_skipped_foreign: 1529
            },
            categories: {}
        }
    };
    if (pathname === "/topup/admin/products") return { status: 200, body: { products: [], total: 0, page: 1, totalPages: 1 } };
    if (pathname === "/topup/admin/category-map") return { status: 200, body: [] };
    if (pathname === "/topup/admin/orders") return { status: 200, body: [] };
    if (pathname === "/reseller/admin/tiers") return { status: 200, body: [{ code: "silver", name: "Silver", discount_percent: 2.5, description: "Tingkatan awal", eligibility: { requirement: "Akun disetujui" }, jumlah_reseller: 4, is_active: true }] };
    if (pathname.startsWith("/reseller/admin/applications")) return { status: 200, body: [] };
    if (pathname === "/reseller/admin/resellers") return { status: 200, body: [] };
    if (pathname.startsWith("/news/admin/articles")) return { status: 200, body: { success: true, data: [], meta: { total: 0, page: 1, total_pages: 1 }, stats: { total: 0, published: 0, draft: 0, scheduled: 0 } } };
    if (pathname === "/ai/knowledge") return { status: 200, body: [] };
    if (pathname === "/admin/ai/status") return { status: 200, body: { providers: [], active_provider: null } };
    if (pathname.startsWith("/admin/ai/logs")) return { status: 200, body: { logs: [] } };
    if (pathname === "/stats/admin/leaderboard") return { status: 200, body: [] };
    if (pathname === "/webhooks/admin/info") return { status: 200, body: { callback_url: "https://nexshop.test/api/topup/tokovoucher-webhook", signing_secret_configured: true } };
    // Iklan berita: bentuk mengikuti newsads.js (data/permintaan/ringkasan).
    // Sebelumnya rute ini tidak ada, jadi matriks melaporkan "unknown route"
    // dan view Iklan Berita tidak pernah teruji.
    if (pathname === "/news/admin/ads") return { status: 200, body: { data: [], permintaan: [], ringkasan: { total: 0, tayang: 0, tayangHitung: 0, klikHitung: 0 } } };
    if (pathname === "/webhooks/admin/endpoints") return { status: 200, body: { endpoints: [] } };
    if (pathname.startsWith("/webhooks/admin/deliveries")) return { status: 200, body: { deliveries: [], meta: { total: 0 } } };
    return null;
}

function contentType(file) {
    const ext = path.extname(file).toLowerCase();
    return ({ ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2" })[ext] || "application/octet-stream";
}

function startFixtureServer({ port = 3000, role = "admin" } = {}) {
    const requests = [];
    const unknown = [];
    const server = http.createServer((req, res) => {
        const url = new URL(req.url, `http://${req.headers.host || "127.0.0.1"}`);
        if (url.pathname.startsWith("/api/")) {
            let body = "";
            req.on("data", (chunk) => { body += chunk; });
            req.on("end", () => {
                requests.push({ method: req.method, path: url.pathname + url.search, body: body.slice(0, 2000) });
                const fixture = fixtureFor(url, req.method, role);
                if (!fixture) {
                    unknown.push({ method: req.method, path: url.pathname + url.search });
                    json(res, 501, { success: false, code: "FIXTURE_ROUTE_UNKNOWN", message: `Tidak ada fixture untuk ${req.method} ${url.pathname}` });
                    return;
                }
                json(res, fixture.status, fixture.body);
            });
            return;
        }

        let rel = decodeURIComponent(url.pathname).replace(/^\/+/, "") || "index.html";
        if (rel === "admin/dashboard") rel = "admin/dashboard.html";
        if (rel === "admin/login") rel = "admin/login.html";
        const file = path.resolve(FRONTEND, rel);
        if (!file.startsWith(FRONTEND) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
            res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
            res.end(`Fixture file not found: ${url.pathname}`);
            return;
        }
        res.writeHead(200, { "Content-Type": contentType(file), "Cache-Control": "no-store" });
        res.end(fs.readFileSync(file));
    });
    return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, "127.0.0.1", () => resolve({ server, base: `http://127.0.0.1:${server.address().port}`, requests, unknown }));
    });
}

module.exports = { startFixtureServer, sample };

