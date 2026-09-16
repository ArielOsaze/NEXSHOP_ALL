const supabase = require("../config/db");
const {
    peekSecurityAction,
    consumeSecurityAction
} = require("../services/securityActionService");
const {
    createPasswordResetToken,
    buildPasswordResetLink
} = require("../services/passwordResetService");
const { resolveUserDisplayName, describeUserAgentParts, maskIp } = require("../services/userNotificationHelpers");

const FRONTEND_URL = (process.env.FRONTEND_URL || "https://nexshop.cloud").replace(/\/$/, "");

// Halaman /security/<id> memanggil endpoint ini untuk menampilkan konteks
// login (perangkat, lokasi, waktu) sebelum user memutuskan mengamankan akun.
// Respons TIDAK pernah memuat IP mentah, ISP, ASN, koordinat, atau user agent.
async function loadEventContext(loginEventId) {
    if (!loginEventId) return null;
    const { data, error } = await supabase
        .from("login_events")
        .select("created_at, browser, os, device_type, city, country, ip_masked, login_context, role, status, auth_method")
        .eq("id", loginEventId)
        .maybeSingle();
    if (error || !data) return null;
    return {
        time: data.created_at,
        device: [data.browser, data.os].filter(Boolean).join(" — ") || null,
        deviceType: data.device_type || null,
        location: [data.city, data.country].filter(Boolean).join(", ") || null,
        ipMasked: data.ip_masked || null,
        loginContext: data.login_context || "user",
        role: data.role || null,
        status: data.status || "success",
        authMethod: data.auth_method || "password"
    };
}

// GET/POST /api/auth/security-action/:id
// Read-only: hanya menampilkan konteks, TIDAK memakai token.
exports.inspectSecurityAction = async (req, res) => {
    const actionId = String(req.params?.id || "").trim();
    if (!actionId || actionId.length > 64) {
        return res.status(400).json({ valid: false, code: "INVALID_ACTION", message: "Tautan keamanan tidak valid." });
    }

    try {
        const result = await peekSecurityAction(actionId);
        if (result.status === "invalid") {
            return res.status(404).json({ valid: false, code: "ACTION_NOT_FOUND", message: "Tautan keamanan tidak ditemukan atau sudah tidak berlaku." });
        }
        if (result.status === "used") {
            return res.status(410).json({ valid: false, code: "ACTION_USED", message: "Tautan keamanan ini sudah pernah digunakan. Kalau kamu memang merasa akunmu tidak aman, segera ganti password." });
        }
        if (result.status === "expired") {
            return res.status(410).json({ valid: false, code: "ACTION_EXPIRED", message: "Tautan keamanan sudah kedaluwarsa. Silakan login lalu ganti password secara manual." });
        }

        const { data: user } = await supabase
            .from("users")
            .select("fullname, email, role")
            .eq("id", result.record.user_id)
            .maybeSingle();

        const context = await loadEventContext(result.record.login_event_id);
        return res.json({
            valid: true,
            expiresAt: result.record.expires_at,
            purpose: result.record.purpose,
            user: {
                name: resolveUserDisplayName(user || {}),
                // Email selalu disamarkan: halaman ini bisa dibuka siapa saja
                // yang memegang tautan, jadi jangan bocorkan alamat lengkap.
                emailMasked: maskEmail(user?.email),
                isStaffAccount: ["admin", "staff"].includes(String(user?.role || "").toLowerCase())
            },
            context
        });
    } catch (error) {
        console.log("inspectSecurityAction error:", error.message);
        return res.status(500).json({ valid: false, code: "SERVER_ERROR", message: "Server gagal memeriksa tautan keamanan." });
    }
};

// POST /api/auth/security-action/:id/consume
// Sekali pakai. Setelah sukses: sesi password lama dicabut (token reset baru
// dibuat) dan user diarahkan mengganti password.
exports.consumeSecurityAction = async (req, res) => {
    const actionId = String(req.params?.id || "").trim();
    if (!actionId || actionId.length > 64) {
        return res.status(400).json({ success: false, code: "INVALID_ACTION", message: "Tautan keamanan tidak valid." });
    }

    try {
        const consumed = await consumeSecurityAction(actionId);
        if (consumed.status === "invalid") {
            return res.status(404).json({ success: false, code: "ACTION_NOT_FOUND", message: "Tautan keamanan tidak ditemukan." });
        }
        if (consumed.status === "used") {
            return res.status(410).json({ success: false, code: "ACTION_USED", message: "Tautan keamanan ini sudah pernah digunakan." });
        }
        if (consumed.status === "expired") {
            return res.status(410).json({ success: false, code: "ACTION_EXPIRED", message: "Tautan keamanan sudah kedaluwarsa." });
        }
        if (consumed.status === "error") {
            return res.status(500).json({ success: false, code: "SERVER_ERROR", message: "Server gagal memproses tautan keamanan." });
        }

        // Terbitkan token reset password sekali pakai yang baru. Token mentah
        // hanya dikirim di respons ini (tidak disimpan, tidak di-log).
        const resetToken = createPasswordResetToken();
        const { error: updateError } = await supabase
            .from("users")
            .update({
                reset_password_token: resetToken.tokenHash,
                reset_password_expires_at: resetToken.expiresAt
            })
            .eq("id", consumed.record.user_id);

        if (updateError) {
            console.log("consumeSecurityAction: gagal menyimpan token reset:", updateError.message);
            return res.status(500).json({ success: false, code: "SERVER_ERROR", message: "Server gagal menyiapkan penggantian password." });
        }

        await supabase
            .from("login_events")
            .update({ risk_level: "secured" })
            .eq("id", consumed.record.login_event_id);

        return res.json({
            success: true,
            message: "Akun diamankan. Lanjutkan dengan mengganti password.",
            resetUrl: buildPasswordResetLink(FRONTEND_URL, resetToken.token),
            resetExpiresAt: resetToken.expiresAt
        });
    } catch (error) {
        console.log("consumeSecurityAction error:", error.message);
        return res.status(500).json({ success: false, code: "SERVER_ERROR", message: "Server gagal memproses tautan keamanan." });
    }
};

function maskEmail(email) {
    const value = String(email || "").trim();
    const at = value.indexOf("@");
    if (at <= 0) return null;
    const local = value.slice(0, at);
    const domain = value.slice(at + 1);
    const visible = local.slice(0, Math.min(2, local.length));
    return `${visible}${"*".repeat(Math.max(1, local.length - visible.length))}@${domain}`;
}

module.exports = {
    inspectSecurityAction: exports.inspectSecurityAction,
    consumeSecurityAction: exports.consumeSecurityAction,
    maskEmail
};
