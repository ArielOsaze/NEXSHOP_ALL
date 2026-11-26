const express = require("express");
const router = express.Router();

// Cache katalog publik di CDN Vercel. Data katalog berubah lambat; tanpa ini
// setiap kunjungan menunggu supplier + Supabase (terukur 5-15 detik).
const cacheKatalogPublik = (req, res, next) => {
    res.set("Cache-Control", "public, s-maxage=120, stale-while-revalidate=600");
    res.set("CDN-Cache-Control", "public, s-maxage=600, stale-while-revalidate=86400");
    res.set("Vercel-CDN-Cache-Control", "public, s-maxage=600, stale-while-revalidate=86400");
    next();
};
const topupController = require("../controllers/topupController");
const authMiddleware = require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");
const superAdminMiddleware = require("../middleware/superAdminMiddleware");
const { requireAdminPin } = require("../middleware/adminPinMiddleware");
const { requireDirectTokoVoucherBuyer } = require("../middleware/directTokovoucherPurchaseMiddleware");
const optionalAuthMiddleware = require("../middleware/optionalAuthMiddleware");
const portalCheckoutAuthMiddleware = require("../middleware/portalCheckoutAuthMiddleware");
const rateLimit = require("express-rate-limit");

const { checkNicknameLimiter, inquiryLimiter, publicCatalogLimiter, promoValidationLimiter, checkoutLimiter, providerWebhookLimiter } = require("../middleware/rateLimiter");

const adminDepositLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Terlalu banyak tiket deposit. Coba lagi 15 menit." }
});

const directTokoVoucherPurchaseLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { code: "DIRECT_TOKOVOUCHER_RATE_LIMITED", message: "Terlalu banyak percobaan pembelian deposit Tokcer. Coba lagi dalam 15 menit." }
});

// Publik

// Public Full Catalog for One Stop Solution
// optionalAuth: guest lihat harga normal, reseller yang login langsung
// lihat harga resellernya (dihitung di server, lihat resellerService).
// --- Etalase bertahap (lazy load) + pencarian sisi server ---
// Tiga route ini menggantikan pola "tarik seluruh katalog sekali jalan".
// Kartu dikirim per halaman, dan pencariannya dijalankan server atas SELURUH
// indeks katalog -- jadi produk yang kartunya belum termuat tetap ketemu.
router.get("/catalog/games", cacheKatalogPublik, publicCatalogLimiter, optionalAuthMiddleware, topupController.getCatalogGames);
router.get("/catalog/operators", cacheKatalogPublik, publicCatalogLimiter, optionalAuthMiddleware, topupController.getCatalogOperators);
router.get("/catalog/group/:jenis/slug/:slug", cacheKatalogPublik, publicCatalogLimiter, optionalAuthMiddleware, topupController.getCatalogGroupBySlug);
router.get("/catalog/group/:jenis/:id/products", cacheKatalogPublik, publicCatalogLimiter, optionalAuthMiddleware, topupController.getCatalogGroupProducts);

// Endpoint lama tetap ada supaya integrasi/halaman yang belum dimigrasi
// tidak rusak mendadak.
router.get("/public-catalog", cacheKatalogPublik, publicCatalogLimiter, optionalAuthMiddleware, topupController.getPublicCatalog);

router.get("/products", cacheKatalogPublik, publicCatalogLimiter, optionalAuthMiddleware, topupController.getProducts);
router.post("/check-nickname", checkNicknameLimiter, topupController.checkNicknameHandler); // publik — cek akun sebelum checkout
router.post("/validate-promo", promoValidationLimiter, topupController.validatePromo); // publik — tombol "Terapkan" kode promo di halaman topup
// Publik tapi di-rate-limit KETAT: tiap cek tagihan motong saldo TokoVoucher
// kita, walaupun customer-nya gak jadi bayar.
router.post("/inquiry-pascabayar", inquiryLimiter, topupController.inquiryPascabayarHandler); // publik — tombol "Cek Tagihan" di checkout Marketplace

// Checkout — boleh guest atau login, sama seperti /api/orders
router.post("/", checkoutLimiter, optionalAuthMiddleware, portalCheckoutAuthMiddleware, topupController.create);

// PEMBELIAN PRIBADI: bukan checkout publik. Semua lapisan harus lulus sebelum
// saldo supplier dipakai: sesi JWT, identitas pemilik yang dibaca ulang dari DB,
// rate limit, lalu Security PIN enam digit.
router.post("/direct-tokovoucher", checkoutLimiter, authMiddleware, requireDirectTokoVoucherBuyer, directTokoVoucherPurchaseLimiter, requireAdminPin, topupController.createDirectTokoVoucher);

// User
router.get("/my", authMiddleware, topupController.getMyOrders);
router.get("/:id/qr.png", topupController.qrOrderPng);
router.get("/:id/cek-qris", publicCatalogLimiter, topupController.cekQrisOrder);
router.get("/public-status/:id", topupController.getPublicStatus); // publik — buat halaman kembali dari pembayaran
router.get("/track/:id", topupController.getPublicDetail); // publik — buat tab "Cek Transaksi"

// Admin
router.get("/admin/products", authMiddleware, adminMiddleware, topupController.getAllProductsAdmin);
router.get("/admin/sync", authMiddleware, adminMiddleware, topupController.syncProducts);
router.put("/admin/products/bulk-status", authMiddleware, adminMiddleware, topupController.bulkUpdateStatus); // aktif/nonaktif massal
router.put("/admin/products/bulk-server-id", authMiddleware, adminMiddleware, topupController.bulkUpdateButuhServerId); // toggle "butuh server id" massal
router.put("/admin/products/bulk-icon", authMiddleware, adminMiddleware, topupController.bulkUpdateIcon); // set icon massal (produk terpilih)
router.put("/admin/products/bulk-markup", authMiddleware, adminMiddleware, topupController.bulkMarkupPrice); // hitung ulang harga jual dari harga modal (markup %/nominal)
router.put("/admin/products/auto-markup", authMiddleware, adminMiddleware, topupController.autoMarkupPrice); // markup otomatis "wajar" (persen dari MARKUP_TIERS utk kategori biasa, admin flat khusus E-Wallet -- lihat hitungMarkupWajar di topupHelpers.js, gak perlu input manual)
router.put("/admin/products/smart-activate", authMiddleware, adminMiddleware, topupController.smartActivateProducts); // aktivasi cerdas: pilih varian termurah per nominal diamond + nonaktifin nominal yg gak/jarang laku
router.put("/admin/products/bulk-kategori", authMiddleware, adminMiddleware, topupController.bulkUpdateKategori); // pindah kategori massal (produk terpilih)
router.put("/admin/products/kategori-status", authMiddleware, adminMiddleware, topupController.setKategoriActive); // toggle satu kategori/game sekaligus
router.put("/admin/products/:id", authMiddleware, adminMiddleware, topupController.updateProduct);
router.delete("/admin/products/bulk", authMiddleware, adminMiddleware, topupController.bulkDeleteProducts); // hapus produk terpilih (checkbox)
router.post("/admin/products/undo", authMiddleware, adminMiddleware, topupController.undoLastAction); // undo aksi bulk paling baru
router.post("/admin/products/redo", authMiddleware, adminMiddleware, topupController.redoLastAction); // redo aksi yang paling terakhir di-undo
router.get("/admin/products/history-status", authMiddleware, adminMiddleware, topupController.getActionHistoryStatus); // status tombol undo/redo
router.delete("/admin/products/:id", authMiddleware, adminMiddleware, topupController.deleteProduct);
router.delete("/admin/products", authMiddleware, adminMiddleware, topupController.deleteAllProducts); // hapus semua (opsional ?kategori=...)
router.put("/admin/category-logo", authMiddleware, adminMiddleware, topupController.updateCategoryLogo); // set logo game utk 1 kategori sekaligus
router.get("/admin/orders", authMiddleware, adminMiddleware, topupController.getAllOrders);
router.post("/admin/orders/:id/actions", authMiddleware, adminMiddleware, topupController.adminOrderAction);
router.get("/admin/balance", authMiddleware, superAdminMiddleware, topupController.getBalance);
router.post("/admin/deposit", authMiddleware, superAdminMiddleware, requireAdminPin, adminDepositLimiter, topupController.createDeposit);
router.post("/admin/sync-full", authMiddleware, adminMiddleware, topupController.syncFullCatalog);
router.get("/admin/sync-status", authMiddleware, adminMiddleware, topupController.getSyncStatus);
router.get("/admin/catalog-summary", authMiddleware, adminMiddleware, topupController.getCatalogSummary);
router.get("/admin/category-map", authMiddleware, adminMiddleware, topupController.getCategoryMap);
router.put("/admin/category-map", authMiddleware, adminMiddleware, topupController.updateCategoryMap);
router.post("/admin/toggle-operator", authMiddleware, adminMiddleware, topupController.toggleOperator);
router.post("/admin/products/apply-filter", authMiddleware, adminMiddleware, topupController.applyToFilter); // terapin aksi ke semua produk yang cocok filter (tanpa centang manual)
router.get("/status/:id", authMiddleware, adminMiddleware, topupController.checkStatus);

// Webhooks — SENGAJA tanpa authMiddleware (dipanggil server iPaymu/TokoVoucher),
// masing-masing diverifikasi keasliannya di dalam controller.
router.post("/notification", providerWebhookLimiter, topupController.handleIpaymuNotification);
router.post("/tokovoucher-webhook", providerWebhookLimiter, topupController.handleTokoVoucherWebhook);

module.exports = router;
