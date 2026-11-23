"use strict";

const express = require("express");
const topupController = require("../controllers/topupController");

const router = express.Router();

// Webhook mutasi dari APK pemantau notifikasi merchant (GoPay/DANA/bank).
// Tanda tangan HMAC diverifikasi di controller; route ini sengaja publik
// karena HP tidak punya sesi login, tetapi tanpa secret tidak bisa dipakai.
router.post("/mutation/:sourceId", topupController.handleMutationWebhook);

module.exports = router;
