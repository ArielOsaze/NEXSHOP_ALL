const express = require("express");
const router = express.Router();
const cachePublik = (req, res, next) => {
    res.set("Cache-Control", "public, s-maxage=60, stale-while-revalidate=600");
    res.set("CDN-Cache-Control", "public, s-maxage=300, stale-while-revalidate=86400");
    res.set("Vercel-CDN-Cache-Control", "public, s-maxage=300, stale-while-revalidate=86400");
    next();
};
const articleController = require("../controllers/newsArticleController");
const marketDataController = require("../controllers/marketDataController");
const subscriberController = require("../controllers/newsSubscriberController");
const pushController = require("../controllers/newsPushController");
const adsController = require("../controllers/newsAdsController");
const authMiddleware = require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");

// ─────────────────────────────────────────────────────────────────────────────
// NexShop News (editorial) — satu-satunya sistem berita yang dipakai.
//
// Sistem lama "Gaming News" (agregator link publisher, tabel `gaming_news`,
// controllers/newsController.js) sudah DIHAPUS: fungsinya digantikan penuh
// oleh editorial di bawah ini, dan mempertahankan dua sistem berita
// berdampingan cuma bikin admin bingung harus nulis di mana. Rute lamanya
// (GET/POST/PUT/PATCH/DELETE /api/news dan /api/news/all, /api/news/preview)
// sekarang balas 404 seperti endpoint tak dikenal lainnya.
//
// Kalau tabel `gaming_news` di Supabase masih ada, dia sudah tidak
// disentuh kode mana pun dan aman dihapus manual kapan saja.
// ─────────────────────────────────────────────────────────────────────────────

// Public endpoints (tidak butuh auth)
// ─────────────────────────────────────────────────────────────────────────────
router.get("/articles", cachePublik,      articleController.getPublicArticles);
router.get("/articles/:slug", articleController.getPublicArticleBySlug);

// Daftar kategori yang benar-benar ada (dipakai menu kategori portal).
// Diletakkan setelah /articles/:slug dan bukan di bawah /articles supaya
// tidak pernah tertukar dengan slug artikel.
router.get("/categories",    articleController.getPublicCategories);

// ── Langganan notifikasi berita ─────────────────────────────────────────────
// ARAHAN PEMILIK TOKO (verbatim):
//   "sama tambahkan fitur langganan biar jdi kalo ada berita baru nexshop
//    kirim notif"
//   "jd notif di hp masuk dr web"
//
//   /subscribe       -- formulir langganan (nama + WhatsApp + email opsional)
//   /push-config     -- kunci publik VAPID untuk peramban
//   /push-subscribe  -- peramban mendaftarkan notifikasi Web Push
//   /push-unsubscribe-- pengunjung mematikan notifikasi di perangkatnya
router.post("/subscribe",        subscriberController.subscribe);
router.get("/push-config",       pushController.config);
router.post("/push-subscribe",   pushController.subscribe);
router.post("/push-unsubscribe", pushController.unsubscribe);

// ── Iklan portal berita ─────────────────────────────────────────────────────
// ARAHAN PEMILIK TOKO (verbatim):
//   "bagusin lagi tambahkan fitur fitur berita lagi biar proper trs
//    tambahkan siapa tau ada pihak yg mau isi iklan"
router.get("/ads",               adsController.daftar);
router.get("/ads/klik/:id",      adsController.klik);
router.post("/pasang-iklan",     adsController.pasangIklan);
router.get("/media-kit",         adsController.mediaKit);

// ── Indeks pasar NYATA ──────────────────────────────────────────────────────
//
// Dipakai strip indeks di portal berita. Angkanya diambil langsung dari
// penyedia data (Bank Sentral Eropa lewat Frankfurter, CoinGecko, Yahoo
// Finance) -- BUKAN data contoh. Yang gagal diambil dibuang, tidak diganti
// angka karangan.
router.get("/market-indices", marketDataController.getIndeksNyata);

// ─────────────────────────────────────────────────────────────────────────────
// EDITORIAL Articles — Admin endpoints (butuh auth + admin role)
// ─────────────────────────────────────────────────────────────────────────────
// Bulk action — HARUS sebelum /:id agar "bulk" tidak ditafsir sebagai ID
router.patch("/admin/articles/bulk",                    authMiddleware, adminMiddleware, articleController.bulkArticleAction);

// ── Iklan portal berita — Admin ─────────────────────────────────────────────
// PATCH status permintaan diletakkan SEBELUM /admin/ads/:id supaya
// "permintaan" tidak ditafsirkan sebagai ID iklan.
router.patch("/admin/ads/permintaan/:id",               authMiddleware, adminMiddleware, adsController.adminStatusPermintaan);
router.get("/admin/ads",                                authMiddleware, adminMiddleware, adsController.adminDaftar);
router.post("/admin/ads",                               authMiddleware, adminMiddleware, adsController.adminTambah);
router.put("/admin/ads/:id",                            authMiddleware, adminMiddleware, adsController.adminUbah);
router.delete("/admin/ads/:id",                         authMiddleware, adminMiddleware, adsController.adminHapus);

router.get("/admin/articles",                           authMiddleware, adminMiddleware, articleController.getAllArticles);
router.post("/admin/articles",                          authMiddleware, adminMiddleware, articleController.createArticle);
router.get("/admin/articles/:id",                       authMiddleware, adminMiddleware, articleController.getArticleById);
router.put("/admin/articles/:id",                       authMiddleware, adminMiddleware, articleController.updateArticle);
router.delete("/admin/articles/:id",                    authMiddleware, adminMiddleware, articleController.deleteArticle);
router.patch("/admin/articles/:id/publish",             authMiddleware, adminMiddleware, articleController.publishArticle);
router.patch("/admin/articles/:id/unpublish",           authMiddleware, adminMiddleware, articleController.unpublishArticle);
router.patch("/admin/articles/:id/schedule",            authMiddleware, adminMiddleware, articleController.scheduleArticle);

// Sources
router.get("/admin/articles/:id/sources",               authMiddleware, adminMiddleware, articleController.getArticleSources);
router.post("/admin/articles/:id/sources",              authMiddleware, adminMiddleware, articleController.addArticleSource);
router.delete("/admin/articles/:id/sources/:sid",       authMiddleware, adminMiddleware, articleController.deleteArticleSource);

module.exports = router;
