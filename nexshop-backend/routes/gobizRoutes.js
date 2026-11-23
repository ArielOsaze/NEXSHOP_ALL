"use strict";

const express = require("express");
const gobiz = require("../services/gobizService");

const router = express.Router();

// Halaman login GoBiz hanya untuk admin. Kunci sederhana lewat header,
// bukan sesi pengguna, karena ini alat operasional server.
function kunciAdmin(req, res, next) {
    const kunci = process.env.GOBIZ_ADMIN_KEY || "";
    if (!kunci) return res.status(503).json({ message: "GOBIZ_ADMIN_KEY belum diatur." });
    if (req.get("x-gobiz-key") !== kunci) return res.status(401).json({ message: "Kunci admin salah." });
    next();
}

router.use(kunciAdmin);

router.get("/status", (req, res) => {
    const s = gobiz.bacaSesi();
    if (!s) return res.json({ connected: false });
    res.json({
        connected: true,
        phone: s.phone_number,
        outlet: s.outlet_name,
        merchant_id: s.merchant_id,
        expires_at: s.expires_at
    });
});

router.post("/request-otp", async (req, res) => {
    try {
        const hasil = await gobiz.requestOtp(req.body?.phone);
        res.json(hasil);
    } catch (e) {
        res.status(e.status || 500).json({ message: e.message });
    }
});

router.post("/verify-otp", async (req, res) => {
    try {
        const sesi = await gobiz.verifyOtp({
            phone: req.body?.phone,
            otp: req.body?.otp,
            otpToken: req.body?.otpToken,
            deviceId: req.body?.deviceId
        });
        res.json({ connected: true, phone: sesi.phone_number, outlet: sesi.outlet_name, merchant_id: sesi.merchant_id });
    } catch (e) {
        res.status(e.status || 500).json({ message: e.message });
    }
});

router.post("/poll", async (req, res) => {
    try {
        res.json(await gobiz.cocokkanPembayaran({ menit: Number(req.body?.menit) || 90 }));
    } catch (e) {
        res.status(e.status || 500).json({ message: e.message });
    }
});

router.delete("/session", (req, res) => {
    gobiz.hapusSesi();
    res.json({ connected: false });
});

module.exports = router;
