"use strict";

const express = require("express");
const crypto = require("crypto");
const gobiz = require("../services/gobizService");
const authMiddleware = require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");
const superAdminMiddleware = require("../middleware/superAdminMiddleware");
const { requireAdminPin } = require("../middleware/adminPinMiddleware");

const router = express.Router();

function kunciEnv() {
    return process.env.GOBIZ_ADMIN_KEY || "";
}

/** Token cookie diturunkan dari kunci; kunci asli tidak pernah dikirim ke browser. */
function tokenCookie() {
    return crypto.createHmac("sha256", kunciEnv()).update("gobiz-admin-v1").digest("hex");
}

function sama(a, b) {
    const x = Buffer.from(String(a || ""));
    const y = Buffer.from(String(b || ""));
    return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function cookieDari(req, nama) {
    const mentah = req.get("cookie") || "";
    for (const bagian of mentah.split(";")) {
        const i = bagian.indexOf("=");
        if (i > 0 && bagian.slice(0, i).trim() === nama) {
            return decodeURIComponent(bagian.slice(i + 1).trim());
        }
    }
    return "";
}

/**
 * Buka sekali: tukar kunci admin dengan cookie HttpOnly 30 hari.
 *
 * Halaman GoBiz adalah alat operasional, bukan halaman publik. Menanam kunci
 * di JavaScript akan membocorkannya ke siapa pun yang membuka View Source.
 * Dengan cookie ini kunci cukup diketik sekali per perangkat.
 */
router.post("/unlock", (req, res) => {
    const kunci = kunciEnv();
    if (!kunci) return res.status(503).json({ message: "GOBIZ_ADMIN_KEY belum diatur." });
    if (!sama(req.body && req.body.key, kunci)) {
        return res.status(401).json({ message: "Kunci admin salah." });
    }

    const aman = req.secure || req.get("x-forwarded-proto") === "https";
    const bagian = [
        `gobiz_admin=${tokenCookie()}`,
        "Path=/",
        "HttpOnly",
        "SameSite=Strict",
        "Max-Age=2592000",
    ];
    if (aman) bagian.push("Secure");
    res.setHeader("Set-Cookie", bagian.join("; "));
    res.json({ ok: true });
});

function kunciValid(req) {
    const kunci = kunciEnv();
    if (!kunci) return false;
    const header = req.get("x-gobiz-key") || "";
    const cookie = cookieDari(req, "gobiz_admin");
    return sama(header, kunci) || sama(cookie, tokenCookie());
}

function kunciSaja(req, res, next) {
    if (kunciValid(req)) return next();
    return res.status(401).json({ message: "Kunci admin salah." });
}

/**
 * Baca status: kunci admin ATAU sesi admin yang sudah login.
 * Tidak perlu PIN — hanya melihat status koneksi.
 */
function bolehBaca(req, res, next) {
    if (kunciValid(req)) return next();
    return authMiddleware(req, res, () => adminMiddleware(req, res, next));
}

/**
 * Ubah koneksi (OTP, polling, putus sesi): kunci admin ATAU Admin + Security PIN.
 * PIN hanya diminta saat ada perubahan, bukan saat membuka panel.
 */
function bolehUbah(req, res, next) {
    if (kunciValid(req)) return next();
    return authMiddleware(req, res, () =>
        superAdminMiddleware(req, res, () =>
            requireAdminPin(req, res, next)
        )
    );
}

router.get("/status", bolehBaca, async (req, res) => {
    const s = await gobiz.bacaSesi();
    if (!s) return res.json({ connected: false });
    res.json({
        connected: true,
        phone: s.phone_number,
        outlet: s.outlet_name,
        merchant_id: s.merchant_id,
        expires_at: s.expires_at
    });
});

router.post("/request-otp", bolehUbah, async (req, res) => {
    try {
        const hasil = await gobiz.requestOtp(req.body?.phone);
        res.json(hasil);
    } catch (e) {
        res.status(e.status || 500).json({ message: e.message });
    }
});

router.post("/verify-otp", bolehUbah, async (req, res) => {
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

router.post("/poll", bolehUbah, async (req, res) => {
    try {
        res.json(await gobiz.cocokkanPembayaran({ menit: Number(req.body?.menit) || 90 }));
    } catch (e) {
        res.status(e.status || 500).json({ message: e.message });
    }
});

router.delete("/session", bolehUbah, async (req, res) => {
    await gobiz.hapusSesi();
    res.json({ connected: false });
});

// Dipanggil cron eksternal (cron-job.org / Vercel Cron) tiap menit.
// Header x-gobiz-key tetap wajib supaya endpoint tidak bisa dipicu publik.
router.get("/cron", kunciSaja, async (req, res) => {
    try {
        const hasil = await gobiz.cocokkanPembayaran({ menit: 120 });
        res.json({ ok: true, ...hasil, waktu: new Date().toISOString() });
    } catch (e) {
        res.status(e.status || 500).json({ ok: false, message: e.message });
    }
});

module.exports = router;
