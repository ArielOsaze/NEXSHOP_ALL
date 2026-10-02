const express = require("express");
const router = express.Router();
const orderController = require("../controllers/orderController");
const authMiddleware = require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");
const superAdminMiddleware = require("../middleware/superAdminMiddleware");
const optionalAuthMiddleware = require("../middleware/optionalAuthMiddleware");
const ownerTestModeGate = require("../middleware/ownerTestModeMiddleware");
const { requireAdminPin } = require("../middleware/adminPinMiddleware");

const { providerWebhookLimiter, checkoutLimiter } = require("../middleware/rateLimiter");

// pakai optionalAuthMiddleware: checkout boleh dari guest (tanpa login) ATAU user login
// ownerTestModeGate hanya bekerja kalau body memuat test_mode; checkout biasa
// (tanpa field itu) sama sekali tidak terpengaruh.
router.post("/", checkoutLimiter, optionalAuthMiddleware, ownerTestModeGate, orderController.create);

// Test order (khusus pemilik). Urutannya SENGAJA di atas rute "/:id/..."
// supaya "admin" tidak pernah tertangkap sebagai :id. POST (bukan GET)
// mengikuti pola modul lain yang bergerbang Security PIN: PIN dikirim di
// body, tidak pernah di query string.
router.get("/test/access", authMiddleware, adminMiddleware, orderController.testOrderAccess);
router.post("/admin/test", authMiddleware, superAdminMiddleware, requireAdminPin, orderController.listTestOrders);
router.post("/admin/test/audit", authMiddleware, superAdminMiddleware, requireAdminPin, orderController.verifyTestOrderAudit);
router.post("/admin/test/:id/action", authMiddleware, superAdminMiddleware, requireAdminPin, orderController.testOrderAction);

router.get("/my", authMiddleware, orderController.getMyOrders);
router.get("/status/:id", orderController.getPublicStatus); // publik — buat halaman kembali dari pembayaran
router.get("/track/:id", orderController.getPublicDetail); // publik — buat tab "Cek Transaksi"
router.get("/", authMiddleware, adminMiddleware, orderController.getAllOrders); // admin dashboard
router.put("/:id/status", authMiddleware, adminMiddleware, orderController.updateOrderStatusAdmin);
router.post("/:id/actions", authMiddleware, adminMiddleware, orderController.adminOrderAction);

// Webhook dari server iPaymu — SENGAJA tanpa authMiddleware, karena yang
// memanggil endpoint ini adalah server iPaymu, bukan user yang login.
// Keasliannya diverifikasi ulang server-to-server di dalam orderController.handleNotification.
router.post("/notification", providerWebhookLimiter, orderController.handleNotification);

module.exports = router;
