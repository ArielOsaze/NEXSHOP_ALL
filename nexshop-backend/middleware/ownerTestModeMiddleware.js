"use strict";

const { canUseTestMode, parseOrderMode, ORDER_MODES } = require("../utils/orderMode");
const { getOwnerEmails } = require("../services/ownerService");

// ===========================================================
// GERBANG MODE TEST ORDER
//
// Dipasang SETELAH optionalAuthMiddleware di route checkout, dan
// memeriksa ULANG identitas ke database — tidak cukup percaya isi JWT.
// Alasannya sama dengan adminSession: kalau role/email seseorang
// berubah, token lama tidak boleh tetap membawa hak istimewa itu.
//
// Aturan (fail closed):
// 1. `order_mode: "test"` hanya boleh dari akun ber-role `admin` yang
//    emailnya terdaftar sebagai pemilik (dashboard → Login & Captcha,
//    fallback env NEXSHOP_OWNER_EMAILS).
// 2. Role dibaca ulang dari tabel users; kalau database tidak bisa
//    dibaca, request DITOLAK (503) — bukan diloloskan.
// 3. Nilai order_mode yang tak dikenal ditolak 400, supaya nilai aneh
//    tidak diam-diam jatuh ke jalur live (atau sebaliknya).
//
// Selama daftar pemilik kosong, seluruh fitur mati dan checkout biasa
// sama sekali tidak terpengaruh.
// ===========================================================

const supabase = require("../config/db");

async function ownerTestModeGate(req, res, next) {
    // Tanpa niat memakai test mode, tidak ada yang perlu diperiksa.
    // (Checkout biasa tidak mengirim order_mode sama sekali.)
    if (!("order_mode" in (req.body || {}))) return next();

    const requested = parseOrderMode(req.body.order_mode);
    if (requested === null) {
        return res.status(400).json({
            code: "ORDER_MODE_INVALID",
            message: "Nilai order_mode tidak valid."
        });
    }
    if (requested !== ORDER_MODES.TEST) return next();

    if (!req.user || !req.user.id) {
        return res.status(401).json({
            code: "TEST_MODE_LOGIN_REQUIRED",
            message: "Mode test order hanya tersedia untuk pemilik toko yang login."
        });
    }

    let live;
    let owners;
    try {
        const { data, error } = await supabase
            .from("users")
            .select("role, email, is_blacklisted")
            .eq("id", req.user.id)
            .maybeSingle();

        if (error) {
            // Coba sekali lagi tanpa is_blacklisted untuk deployment lama.
            const ulang = await supabase.from("users").select("role, email").eq("id", req.user.id).maybeSingle();
            if (ulang.error) throw ulang.error;
            live = ulang.data ? { role: ulang.data.role, email: ulang.data.email, is_blacklisted: false } : null;
        } else {
            live = data;
        }

        // Daftar pemilik ikut dibaca di blok yang sama supaya kegagalan
        // membacanya tetap fail-closed (bukan diam-diam mengizinkan).
        owners = await getOwnerEmails();
    } catch (err) {
        console.error("ownerTestModeGate: gagal verifikasi identitas:", err.message || err);
        return res.status(503).json({
            code: "TEST_MODE_AUTH_UNAVAILABLE",
            message: "Status akun tidak dapat diverifikasi. Coba lagi sebentar."
        });
    }

    if (!live || live.is_blacklisted || !canUseTestMode({ role: live.role, email: live.email, owners })) {
        return res.status(403).json({
            code: "TEST_MODE_FORBIDDEN",
            message: "Mode test order hanya untuk pemilik toko."
        });
    }

    // Dipakai controller untuk audit; diambil dari database, bukan JWT.
    req.testOrderOwner = { id: req.user.id, email: live.email, role: live.role };
    return next();
}

module.exports = ownerTestModeGate;
