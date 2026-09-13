const express = require("express");
const router = express.Router();
const checkoutController = require("../controllers/saybotCheckoutController");
const { checkoutLimiter } = require("../middleware/rateLimiter");

router.post("/checkout", checkoutLimiter, checkoutController.create);

module.exports = router;
