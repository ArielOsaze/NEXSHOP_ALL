const express = require("express");
const router = express.Router();
const marketplacePromoController = require("../controllers/marketplacePromoController");
const authMiddleware = require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");

// ===========================================================
// PROMO MARKETPLACE
//
// Berbeda dari `promoRoutes.js` (banner topup) dan `promoCodeRoutes.js`
// (diskon checkout). Ketiganya dipasang di path yang berbeda supaya tidak
// ada yang saling menimpa:
//   /api/promos            -> banner topup
//   /api/promo-codes       -> diskon checkout
//   /api/marketplace-promos -> kartu promo marketplace
// ===========================================================

// Publik — dipakai marketplace.html untuk menampilkan kartu promo.
router.get("/", marketplacePromoController.getPublicPromos);

// Admin — kelola promo, termasuk yang nonaktif.
router.get("/all", authMiddleware, adminMiddleware, marketplacePromoController.getAllPromosAdmin);
router.post("/", authMiddleware, adminMiddleware, marketplacePromoController.createPromo);
router.put("/:id", authMiddleware, adminMiddleware, marketplacePromoController.updatePromo);
router.delete("/:id", authMiddleware, adminMiddleware, marketplacePromoController.deletePromo);

module.exports = router;
