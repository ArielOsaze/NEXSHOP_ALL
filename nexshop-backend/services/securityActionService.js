const crypto = require("crypto");
const supabase = require("../config/db");

// ===========================================================
// SECURITY ACTION TOKEN — tautan aman berumur pendek untuk notifikasi login.
//
// Masalah yang diperbaiki: notifikasi login dulu menempelkan link reset
// password LENGKAP (token 64 hex) langsung di pesan WhatsApp. Pesan jadi
// panjang, dan kalau pesan itu diteruskan/di-screenshot, token reset ikut
// bocor dan bisa dipakai orang lain.
//
// Sekarang yang dikirim cuma ID pendek: https://nexshop.cloud/security/<id>
// - ID = 16 karakter base64url (~96 bit entropi) -> tidak bisa ditebak.
// - Yang disimpan di database HANYA sha256(id), bukan ID mentah.
// - Sekali pakai (consumed_at) dan otomatis kedaluwarsa (default 15 menit).
// ===========================================================

const DEFAULT_TTL_MINUTES = Number(process.env.SECURITY_ACTION_TTL_MINUTES || 15);
const ID_BYTES = 12; // 12 byte -> 16 karakter base64url

function createActionId() {
    return crypto.randomBytes(ID_BYTES).toString("base64url");
}

function hashActionId(actionId) {
    return crypto.createHash("sha256").update(String(actionId), "utf8").digest("hex");
}

function safeEqualHex(a, b) {
    const left = Buffer.from(String(a || ""), "utf8");
    const right = Buffer.from(String(b || ""), "utf8");
    if (left.length !== right.length || left.length === 0) return false;
    return crypto.timingSafeEqual(left, right);
}

function buildSecurityActionUrl(frontendUrl, actionId) {
    const base = String(frontendUrl || "").replace(/\/$/, "") || "https://nexshop.cloud";
    return `${base}/security/${actionId}`;
}

/**
 * Buat token aksi keamanan baru. Mengembalikan ID mentah (untuk dipasang di
 * tautan WhatsApp) DAN id baris database — pemanggil tidak perlu tahu hash.
 */
async function createSecurityAction({ userId, loginEventId = null, purpose = "secure_account", ttlMinutes = DEFAULT_TTL_MINUTES }) {
    if (!userId) return { success: false, reason: "missing_user_id" };
    const actionId = createActionId();
    const expiresAt = new Date(Date.now() + Math.max(1, ttlMinutes) * 60 * 1000).toISOString();
    const { error } = await supabase.from("security_action_tokens").insert([{
        id: actionId,
        user_id: userId,
        login_event_id: loginEventId,
        token_hash: hashActionId(actionId),
        purpose,
        expires_at: expiresAt
    }]);
    if (error) return { success: false, reason: "storage_failed", error: error.message };
    return { success: true, actionId, expiresAt };
}

/**
 * Baca token tanpa memakainya (dipakai halaman /security/<id> untuk
 * menampilkan konteks login). Token mentah tidak pernah dikembalikan.
 */
async function peekSecurityAction(actionId) {
    if (!actionId) return { status: "invalid" };
    const { data, error } = await supabase
        .from("security_action_tokens")
        .select("id, user_id, login_event_id, token_hash, purpose, expires_at, consumed_at")
        .eq("id", actionId)
        .maybeSingle();
    if (error || !data) return { status: "invalid" };
    if (!safeEqualHex(hashActionId(actionId), data.token_hash)) return { status: "invalid" };
    if (data.consumed_at) return { status: "used", expiresAt: data.expires_at };
    if (!data.expires_at || new Date(data.expires_at) <= new Date()) return { status: "expired", expiresAt: data.expires_at };
    return { status: "valid", record: data };
}

/**
 * Pakai token sekali. Atomik: UPDATE hanya menang kalau consumed_at masih
 * NULL, jadi dua permintaan bersamaan tidak bisa dua-duanya lolos.
 */
async function consumeSecurityAction(actionId) {
    const peeked = await peekSecurityAction(actionId);
    if (peeked.status !== "valid") return peeked;

    const { data: consumed, error } = await supabase
        .from("security_action_tokens")
        .update({ consumed_at: new Date().toISOString() })
        .eq("id", actionId)
        .is("consumed_at", null)
        .select("id, user_id, login_event_id, purpose, expires_at")
        .maybeSingle();

    if (error) return { status: "error", error: error.message };
    if (!consumed) return { status: "used" };
    return { status: "valid", record: consumed };
}

module.exports = {
    DEFAULT_TTL_MINUTES,
    buildSecurityActionUrl,
    createSecurityAction,
    peekSecurityAction,
    consumeSecurityAction,
    hashActionId
};
