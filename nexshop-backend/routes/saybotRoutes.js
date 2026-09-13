const express = require("express");
const router = express.Router();
const checkoutController = require("../controllers/saybotCheckoutController");
const { checkoutLimiter } = require("../middleware/rateLimiter");
const authMiddleware = require("../middleware/authMiddleware");

router.post("/checkout", checkoutLimiter, authMiddleware, checkoutController.create);
router.get("/entitlement/:id", checkoutController.entitlement);

module.exports = router;
