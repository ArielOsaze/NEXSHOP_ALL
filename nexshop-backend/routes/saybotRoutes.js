const express = require("express");
const router = express.Router();
const checkoutController = require("../controllers/saybotCheckoutController");
const internalController = require("../controllers/saybotInternalController");
const { checkoutLimiter } = require("../middleware/rateLimiter");
const { requireInternalSignature, acceptSignatureOrSession } = require("../utils/saybotInternalSignature");

/**
 * ── RUTE INTERNAL: HANYA UNTUK SERVER SAYBOT ────────────────────────────────────────────────────
 *
 * Keduanya dipanggil server-ke-server, tanpa sesi pengguna, jadi dibuktikan dengan tanda tangan HMAC
 * atas body + timestamp — bukan header statis yang, sekali bocor, bisa dipakai siapa saja untuk
 * mengirim kode ke nomor sembarang atas biaya NexShop.
 *
 * Body mentahnya disalin di `server.js` lewat opsi `verify` milik `express.json()`, BUKAN oleh
 * middleware di sini. Alasannya penting: `express.json()` global berjalan lebih dulu dan sudah
 * menghabiskan stream, jadi middleware yang mencoba membaca `req.on('data')` tidak akan pernah
 * menerima apa pun — dan karena `end` juga tidak menyala, request-nya malah menggantung tanpa
 * balasan. Hanya opsi `verify` yang dipanggil dengan byte asli.
 */
router.post("/otp", requireInternalSignature, internalController.sendOtp);
router.post("/verify-human", requireInternalSignature, internalController.verifyHuman);

/**
 * ── CHECKOUT: DIBUKA UNTUK PUBLIK, DIBUKTIKAN DENGAN TANDA TANGAN ───────────────────────────────
 *
 * Rute ini tidak lagi memakai `authMiddleware` NexShop. Sebelum pemisahan auth, pembeli SayBot punya
 * akun di `public.users` dan token NexShop-nya bisa diverifikasi di sini. Setelah pemisahan akun itu
 * tidak ada lagi, jadi yang datang adalah pernyataan identitas yang ditandatangani SayBot — dan
 * tanda tangan itulah yang menggantikan verifikasi token.
 *
 * `entitlement` tetap publik karena hanya membaca order berdasarkan id + email, dan emailnya harus
 * cocok persis.
 */
router.post("/checkout", acceptSignatureOrSession, checkoutLimiter, checkoutController.create);
router.get("/entitlement/:id", checkoutController.entitlement);

module.exports = router;
