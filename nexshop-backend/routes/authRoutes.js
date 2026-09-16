const express = require("express");
const router = express.Router();

const authController = require("../controllers/authController");
const securityActionController = require("../controllers/securityActionController");
const authMiddleware = require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");
const superAdminMiddleware = require("../middleware/superAdminMiddleware");
const { requireAdminPin } = require("../middleware/adminPinMiddleware");
const { loginLimiter, loginAccountLimiter, adminLoginLimiter, registerLimiter, otpVerifyLimiter, otpResendLimiter, forgotPasswordLimiter, forgotPasswordAccountLimiter, resetPasswordLimiter, securityActionLimiter } = require("../middleware/rateLimiter");

router.post("/register", registerLimiter, authController.register);
router.post("/login", loginLimiter, loginAccountLimiter, adminLoginLimiter, authController.login);
router.get("/public-config", authController.publicAuthConfig);
router.get("/google/start", authController.googleStart);
router.get("/google/callback", authController.googleCallback);
router.post("/google/exchange", authController.googleExchange);
router.get("/google/link/start", authMiddleware, authController.googleLinkStart);
router.post("/verify-otp", otpVerifyLimiter, authController.verifyOtp);
router.post("/resend-otp", otpResendLimiter, authController.resendOtp);
router.post("/forgot-password", forgotPasswordLimiter, forgotPasswordAccountLimiter, authController.forgotPassword);
router.post("/reset-password", resetPasswordLimiter, authController.resetPassword);

// Tautan keamanan dari notifikasi login (mis. /security/<id-pendek>).
// GET hanya membaca konteks; POST memakai token sekali pakai. Keduanya
// dibatasi supaya ID pendek tidak bisa ditebak beruntun.
router.get("/security-action/:id", securityActionLimiter, securityActionController.inspectSecurityAction);
router.post("/security-action/:id/consume", securityActionLimiter, securityActionController.consumeSecurityAction);

// Riwayat login untuk akun yang sedang login (dipakai halaman Akun > Keamanan).
router.get("/login-activity", authMiddleware, securityActionLimiter, authController.getOwnLoginActivity);

// Admin — buka blokir rate-limit login untuk 1 IP (lihat authController.unlockLoginIp)
router.post("/admin/blocked-ips", authMiddleware, superAdminMiddleware, requireAdminPin, authController.listBlockedIps);
router.post("/admin/unlock-login", authMiddleware, superAdminMiddleware, requireAdminPin, authController.unlockLoginIp);

// Admin — Login Activity dashboard (semua user, metadata lengkap untuk audit)
router.get("/admin/login-activity", authMiddleware, adminMiddleware, securityActionLimiter, authController.getAdminLoginActivity);

module.exports = router;
