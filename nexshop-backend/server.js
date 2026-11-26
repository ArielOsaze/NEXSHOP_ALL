const path = require("path");
const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const rateLimit = require("express-rate-limit");

dotenv.config();

const PORT = process.env.PORT || 3000;

// Validasi ini harus mendahului require route/controller karena beberapa di
// antaranya membuat klien Supabase saat modul dimuat.
if (process.env.NODE_ENV === "production") {
    const requiredEnvironment = ["JWT_SECRET", "SUPABASE_URL", "SUPABASE_SERVICE_KEY", "FRONTEND_URL", "BACKEND_URL"];
    const missingEnvironment = requiredEnvironment.filter((name) => !process.env[name]);
    if (missingEnvironment.length) {
        throw new Error(`Environment production belum lengkap: ${missingEnvironment.join(", ")}`);
    }
}

require("./config/db");

const imgRoutes = require("./routes/imgRoutes");
const authRoutes = require("./routes/authRoutes");
const orderRoutes = require("./routes/orderRoutes");
const saybotRoutes = require("./routes/saybotRoutes");
const productRoutes = require("./routes/productRoutes");
const userRoutes = require("./routes/userRoutes");
const promoRoutes = require("./routes/promoRoutes");
const authMiddleware = require("./middleware/authMiddleware");
const uploadRoutes = require("./routes/uploadRoutes");
const topupRoutes = require("./routes/topupRoutes");
const resellerRoutes = require("./routes/resellerRoutes");
const settingsRoutes = require("./routes/settingsRoutes");
const webhookRelayRoutes = require("./routes/webhookRelayRoutes");
const promoCodeRoutes = require("./routes/promoCodeRoutes");
const marketplacePromoRoutes = require("./routes/marketplacePromoRoutes");
const waCampaignRoutes = require("./routes/waCampaignRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const akuntuntasRoutes = require("./routes/akuntuntasRoutes"); // jembatan pembayaran AkunTuntas
const lumawallRoutes = require("./routes/lumawallRoutes"); // jembatan pembayaran LumaWall
const adminApprovalRoutes = require("./routes/adminApprovalRoutes");
const statsRoutes = require("./routes/statsRoutes");
const newsRoutes = require("./routes/newsRoutes");
const seoRoutes = require("./routes/seoRoutes");
const docsRoutes = require("./routes/docsRoutes");
const aiRoutes = require("./routes/aiRoutes");
const ratingRoutes = require("./routes/ratingRoutes");
const musicRoutes = require("./routes/musicRoutes");
const walletRoutes = require("./routes/walletRoutes");
const resellerApiRoutes = require("./routes/resellerApiRoutes");
const whatsappContactRoutes = require("./routes/whatsappContactRoutes");
const sitemapController = require("./controllers/sitemapController");
const ssrController = require("./controllers/ssrController");
const { startTopupStatusPoller } = require("./jobs/topupStatusPoller");
const { startRetryPoller } = require("./jobs/notificationRetryPoller");
const { startScheduledPublishPoller } = require("./jobs/scheduledPublishPoller");
const { mulaiPollerNotifikasiBerita } = require("./jobs/newsNotifyPoller");
const { startCatalogSyncPoller } = require("./jobs/catalogSyncPoller");
const { startWebhookRelayPoller } = require("./jobs/webhookRelayPoller");
const { startWaCampaignPoller } = require("./jobs/waCampaignPoller");
const { mulaiPenyegar: mulaiPenyegarIndeks } = require("./controllers/marketDataController");
const { getWaApiConfig } = require("./config/settings");
const { syncWaGatewayRuntimeKey } = require("./utils/waGatewayRuntimeSync");
const { observeRequest } = require("./services/anomalyDetectionService");

const app = express();

// Backend ini jalan di belakang Nginx (reverse proxy) yang nge-set header
// X-Forwarded-For dengan IP asli client (lihat nginx-nexshop.conf). Tanpa
// baris ini, Express nganggep SEMUA request datengnya dari Nginx sendiri
// (127.0.0.1) -- itu bikin rate limiter di bawah salah sasaran (nge-batesin
// SEMUA orang bareng-bareng kayak 1 IP tunggal), dan express-rate-limit
// versi baru malah bakal nolak request sama sekali (validation error) kalau
// dia liat ada X-Forwarded-For tapi trust proxy belum di-set. "1" artinya:
// percaya IP dari PERSIS 1 lapis proxy di depan app ini (si Nginx itu).
app.set("trust proxy", 1);

// =========================
// Config
// =========================
// =========================
// Middleware
// =========================
app.disable("x-powered-by");

const allowedOrigins = ["https://nexshop.cloud", "https://www.nexshop.cloud"];
const isProduction = process.env.NODE_ENV === "production";
if (!isProduction) allowedOrigins.push("http://127.0.0.1:5500", "http://localhost:5500");
if (process.env.FRONTEND_URL) {
    const cleanFrontendUrl = process.env.FRONTEND_URL.replace(/\/$/, "");
    if (!allowedOrigins.includes(cleanFrontendUrl)) {
        allowedOrigins.push(cleanFrontendUrl);
    }
}

// ADDITIONAL_CORS_ORIGINS: origin tambahan boleh dipisah koma di .env
// (mis. ADDITIONAL_CORS_ORIGINS=http://localhost:5501,http://localhost:8080)
if (process.env.ADDITIONAL_CORS_ORIGINS) {
    process.env.ADDITIONAL_CORS_ORIGINS.split(",").forEach((o) => {
        const clean = o.trim().replace(/\/$/, "");
        if (clean && !allowedOrigins.includes(clean)) allowedOrigins.push(clean);
    });
}

app.use(cors({
    // Pakai callback agar Live Server di port berapa pun dan semua
    // localhost/127.0.0.1 tetap bisa hit API tanpa harus edit
    // allowedOrigins setiap ganti port. Di production, hanya domain yang
    // terdaftar di atas yang diizinkan — localhost sendiri tidak bisa
    // diakses dari internet sehingga aman untuk selalu diizinkan.
    origin: (origin, callback) => {
        // Request tanpa Origin header (curl, Postman, server-to-server) → izinkan
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) return callback(null, true);
        // Localhost/127.0.0.1 (port berapapun) selalu aman diizinkan karena
        // tidak dapat diakses dari internet — ini mencegah CORS error saat
        // Live Server berjalan di port yang berbeda dari yang ada di daftar.
        if (!isProduction && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
            return callback(null, true);
        }
        callback(null, false);
    },
    credentials: true,
    exposedHeaders: ["X-Admin-Pin-Error"]
}));

/**
 * ── BODY MENTAH UNTUK TANDA TANGAN ──────────────────────────────────────────────────────────────
 *
 * `verify` dipanggil body-parser dengan buffer body MENTAH sebelum di-parse. Di situ byte asli
 * disalin ke `req.rawBody`.
 *
 * Kenapa tidak lewat middleware sendiri yang membaca stream: `express.json()` di bawah ini berjalan
 * lebih dulu dan sudah menghabiskan stream-nya, jadi handler terpisah tidak akan pernah menerima data
 * — tanda tangan HMAC-nya akan selalu dihitung atas string kosong dan setiap permintaan SayBot
 * ditolak. `verify` adalah satu-satunya titik di mana byte asli masih ada.
 *
 * Hanya disalin untuk rute internal SayBot, supaya request biasa tidak menahan salinan body di memori
 * tanpa alasan.
 */
function captureRawBody(req, _res, buf) {
    // SayBot butuh raw body untuk verifikasi tanda tangan; webhook mutasi QRIS
    // juga, karena HMAC-nya dihitung atas byte persis yang dikirim HP.
    const butuhRaw = req.path.startsWith("/api/saybot/") || req.path.startsWith("/api/pay/");
    if (butuhRaw && buf && buf.length) {
        req.rawBody = buf.toString("utf8");
    }
}

app.use(express.json({ limit: "100kb", verify: captureRawBody }));
app.use(express.urlencoded({ extended: false, limit: "100kb" }));

// API responses are private by default. Public catalog endpoints may explicitly
// override this with a documented cache policy after their data is built.
app.use((req, res, next) => {
    if (req.path.startsWith("/api/")) {
        res.setHeader("Cache-Control", "no-store");
    }
    next();
});

// Observe API responses before the rate limiters so repeated 429 responses
// themselves become a signal. The observer is response-finish only and never
// blocks or changes the request outcome.
app.use((req, res, next) => {
    observeRequest(req, res);
    next();
});

// Batas 300/15 menit kekecilan buat dashboard admin: satu sesi kerja di tab
// Topup aja (polling status sync tiap 3 detik + muat ulang tabel tiap habis
// aksi massal) gampang nembus 300 request, dan begitu kena limit SEMUA
// panel dashboard serempak nampilin "gagal mengambil data" -- kelihatan
// kayak backend-nya rusak padahal cuma kena rate limit sendiri.
//
// Endpoint /api/admin/* dikasih jatah sendiri yang lebih longgar; endpoint
// publik tetap 300 seperti semula.
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Terlalu banyak permintaan. Coba lagi beberapa menit." },
    // Hanya webhook provider yang dikecualikan. Pengecekan substring lama
    // membuat setiap endpoint dengan kata "notification" ikut melewati limit.
    // Rute admin juga dilewat di sini karena udah dijaga adminApiLimiter --
    // kalau enggak, request dashboard kehitung DUA KALI (di limiter admin
    // DAN di limiter publik) dan tetap mentok di 300.
    skip: (req) =>
        WEBHOOK_PATHS.includes(req.path) || isAdminApiPath(req.path) || CONFIG_PUBLIK_PATHS.includes(req.path)
});

// Endpoint konfigurasi publik: dibutuhkan SETIAP halaman agar bisa dimuat.
// Dipisahkan dari jatah umum supaya satu halaman bermasalah tidak pernah
// menghabiskan kuota seluruh situs (pernah terjadi: halaman login memuat
// ulang tanpa henti sampai 10.779 permintaan, lalu Turnstile dan katalog
// gagal dimuat untuk SEMUA pengunjung).
const CONFIG_PUBLIK_PATHS = ["/auth/public-config", "/security/config", "/config/public", "/health"];

const WEBHOOK_PATHS = ["/orders/notification", "/topup/notification", "/topup/tokovoucher-webhook", "/wallet/notification"];

// Dicek relatif terhadap mount point "/api" (req.path di dalam middleware
// yang dipasang di app.use("/api", ...) udah dipotong prefix-nya).
const ADMIN_API_PREFIXES = ["/admin", "/topup/admin", "/reseller/admin", "/wallet/admin", "/webhooks/admin", "/stats/overview", "/stats/export-orders", "/stats/system-health", "/settings", "/whatsapp/contacts"];

function isAdminApiPath(path) {
    return ADMIN_API_PREFIXES.some((prefix) => path === prefix || path.startsWith(prefix + "/"));
}

const adminApiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 2000,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Terlalu banyak permintaan dari dashboard. Tunggu sebentar lalu muat ulang." }
});
// Limiter admin dipasang duluan; limiter publik di bawahnya sengaja
// nge-skip rute yang sama supaya gak dobel hitung.
app.use("/api", (req, res, next) => (isAdminApiPath(req.path) ? adminApiLimiter(req, res, next) : next()));
app.use("/api", apiLimiter);

// Jaga-jaga: kalau ada request PUT/POST yang body-nya kosong/gak ke-parse
// (mis. Content-Type gak ke-set, atau body literally kosong), req.body bisa
// jadi undefined. Beberapa controller langsung destructure req.body tanpa
// cek dulu — tanpa ini, itu bikin server 500 crash mentah-mentah
// ("Cannot destructure property '...' of 'req.body' as it is undefined").
app.use((req, res, next) => {
    if (!req.body) req.body = {};
    next();
});

// Static Folder
app.use(express.static(path.join(__dirname, "public")));

// =========================
// API Routes
// =========================
app.get("/api/sitemap", sitemapController.generateSitemap);
app.get("/sitemap.xml", sitemapController.generateSitemap);
app.use("/api/seo", seoRoutes);
app.use("/api/docs", docsRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/saybot", saybotRoutes);
app.use("/api/products", productRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/users", userRoutes);
app.use("/api/promo", promoRoutes);
app.use("/api/img", imgRoutes);
app.use("/api/topup", topupRoutes);
app.use("/api/pay", require("./routes/payRoutes"));
app.use("/api/gobiz", require("./routes/gobizRoutes"));
app.use("/api/wallet", walletRoutes);
app.use("/api/v1/reseller", resellerApiRoutes);
app.use("/api/reseller", resellerRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/webhooks", webhookRelayRoutes);
app.use("/api/promo-codes", promoCodeRoutes);
// Kartu promo sidebar Marketplace — sistem TERPISAH dari /api/promo
// (banner topup) dan /api/promo-codes (diskon checkout).
app.use("/api/marketplace-promos", marketplacePromoRoutes);
app.use("/api/wa-marketing", waCampaignRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/akuntuntas", akuntuntasRoutes); // jembatan pembayaran AkunTuntas
app.use("/api/lumawall", lumawallRoutes); // jembatan pembayaran LumaWall
app.use("/api/admin/approvals", adminApprovalRoutes);
app.use("/api/admin/stats", statsRoutes);
app.use("/api/news", newsRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/admin/ai", aiRoutes);
app.use("/api/ratings", ratingRoutes);
app.use("/api/music", musicRoutes);
app.use("/api/whatsapp/contacts", whatsappContactRoutes);
app.use("/api/stats", statsRoutes); // sama router — /api/stats/public dibuka publik, /api/stats/overview tetap butuh admin

// Endpoint diagnostik hanya tersedia saat development.
if (process.env.NODE_ENV !== "production") {
    app.post("/tes", (req, res) => res.json({ status: "OK" }));
}

// =========================
// Protected Route
// =========================
app.get("/profile", authMiddleware, (req, res) => {
    res.json({
        message: "Selamat datang",
        user: req.user
    });
});

// =========================
// Home & SSR
// =========================
app.get("/", (req, res) => {
    res.send("Backend NexShop Berjalan");
});

// Umpan RSS portal berita — HARUS sebelum /berita/:slug supaya "rss.xml"
// tidak ditafsirkan sebagai slug artikel.
app.get("/berita/rss.xml", ssrController.renderRss);
// Peta situs berita (seluruh artikel) — juga harus sebelum /berita/:slug
app.get("/berita/sitemap.xml", ssrController.renderNewsSitemap);
    app.get("/berita/news-sitemap.xml", ssrController.renderGoogleNewsSitemap);
app.get("/berita/:slug", ssrController.renderArticle);

// =========================
// 404 Handler
// =========================
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Endpoint tidak ditemukan"
    });
});

// =========================
// Global Error Handler
// =========================
app.use((err, req, res, next) => {
    console.error("❌ Server Error:", err);

    const status = Number(err.status) >= 400 && Number(err.status) < 600 ? Number(err.status) : 500;
    res.status(status).json({
        success: false,
        message: process.env.NODE_ENV === "production" ? "Terjadi kesalahan pada server" : (err.message || "Internal Server Error")
    });
});

// =========================
// Start Server
// =========================
async function syncWaGatewayRuntimeConfig(attempt = 0) {
    try {
        const { url, key } = await getWaApiConfig({ fresh: true });
        const result = await syncWaGatewayRuntimeKey({ url, key });
        if (result.attempted) {
            console.log(`🔐 WA gateway runtime synchronized at ${result.url}`);
        }
    } catch (error) {
        if (attempt < 4) {
            setTimeout(() => syncWaGatewayRuntimeConfig(attempt + 1), 2000).unref();
            return;
        }
        console.error("⚠️ WA gateway runtime sync gagal:", error.message);
    }
}

// Di Vercel, Express dibungkus sebagai satu fungsi (api/index.js) dan
// platform yang menangani HTTP — jangan buka port sendiri.
if (process.env.VERCEL !== "1") {
app.listen(PORT, () => {
    console.log("=================================");
    console.log("🚀 NexShop Backend Running");
    console.log(`🌐 URL          : http://localhost:${PORT}`);
    console.log(`📦 Environment  : ${process.env.NODE_ENV || "development"}`);
    console.log(`🗄️ Database     : Supabase`);
    console.log("=================================");

    // Runtime key di gateway harus selalu mengikuti key yang tersimpan di
    // dashboard/database. Gagal sementara akan dicoba ulang tanpa memblokir
    // backend atau menampilkan nilai secret ke log.
    syncWaGatewayRuntimeConfig();

    // Poller latar hanya nyala kalau ENABLE_POLLERS=1. Default mati supaya
    // menjalankan backend secara lokal tidak memicu notifikasi/payment/sync
    // ke provider live. Set ENABLE_POLLERS=1 di production untuk mengaktifkan.
    if (process.env.ENABLE_POLLERS === "1") {
        startTopupStatusPoller();
    require("./jobs/gobizPoller").startGobizPoller();
        startRetryPoller();
        startScheduledPublishPoller();
        // Notifikasi berita: Web Push ke HP pembaca + digest WhatsApp/email
        // untuk pelanggan yang mengisi nomornya.
        mulaiPollerNotifikasiBerita();
        startCatalogSyncPoller();
        startWebhookRelayPoller();
        startWaCampaignPoller();

        // Indeks pasar di portal berita harus selalu baru. Penyegar ini
        // mengambil data dari penyedia tiap 60 detik tanpa menunggu ada
        // pengunjung, jadi halaman tidak pernah menampilkan harga basi.
        mulaiPenyegarIndeks();
        console.log("📈 Penyegar indeks pasar aktif (60 detik)");
    } else {
        console.log("⏸️  Background pollers dimatikan (set ENABLE_POLLERS=1 untuk mengaktifkan)");
    }
});
}

module.exports = app;
