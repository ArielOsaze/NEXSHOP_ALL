const supabase = require("../config/db");
const { sendUserSecurityWhatsApp } = require("./userWhatsAppService");
const {
    buildAdminLoginMessage,
    buildUserLoginMessage,
    getClientIp,
    lookupIpLocation,
    describeUserAgentParts,
    buildDeviceFingerprint,
    maskIp
} = require("./userNotificationHelpers");
const { createSecurityAction, buildSecurityActionUrl } = require("./securityActionService");
const { rolesFor } = require("../middleware/adminRoles");

const FRONTEND_URL = (process.env.FRONTEND_URL || "https://nexshop.cloud").replace(/\/$/, "");

// ===========================================================
// KLASIFIKASI LOGIN
//
// Sumber kebenaran adalah ROLE DARI DATABASE (req.user.role di sini berasal
// dari baris users yang baru dibaca saat login), BUKAN route frontend dan
// bukan juga `login_context` yang dikirim browser. Alasannya:
//
// - Admin/staff boleh login ke storefront sebagai sesi belanja biasa.
// - `login_context` cuma menandai halaman mana yang dipakai, dan itu bisa
//   dikirim siapa saja lewat request body.
//
// Role yang dianggap dashboard: `admin` (Super Admin) dan `staff`
// (lihat middleware/adminRoles.js -> rolesFor("dashboard")).
// ===========================================================
function isDashboardRole(role) {
    return rolesFor("dashboard").includes(String(role || "").trim().toLowerCase());
}

function classifyLogin(user, explicitContext) {
    const role = String(user?.role || "").trim().toLowerCase();
    if (isDashboardRole(role)) return "admin";
    // Role tak dikenal + konteks admin eksplisit tetap diperlakukan sebagai
    // login dashboard supaya tidak ada celah "login admin tanpa notifikasi".
    const requested = String(explicitContext || "").trim().toLowerCase();
    if (requested === "admin" && role !== "user") return "admin";
    return "user";
}

/**
 * Simpan metadata login LENGKAP untuk audit internal.
 *
 * Semua yang sengaja TIDAK ditampilkan di WhatsApp (IP mentah, ISP, ASN,
 * organisasi, koordinat, kode pos, zona waktu, domain jaringan, user agent
 * mentah) tersimpan di sini. Gagal menyimpan audit tidak boleh menggagalkan
 * login, jadi error-nya hanya dicatat di log server.
 */
async function recordLoginEvent({
    user,
    loginContext,
    authMethod,
    status,
    ip,
    userAgent,
    location,
    deviceFingerprint,
    isNewDevice,
    isNewLocation,
    sessionId,
    riskLevel
}) {
    const parts = describeUserAgentParts(userAgent);
    const row = {
        user_id: user.id,
        email: user.email || null,
        role: user.role || null,
        login_context: loginContext,
        auth_method: authMethod,
        status,
        ip: ip || null,
        ip_masked: maskIp(ip),
        user_agent: String(userAgent || "").slice(0, 500) || null,
        browser: parts.browser,
        os: parts.os,
        device_type: parts.deviceType,
        device_fingerprint: deviceFingerprint || null,
        session_id: sessionId || null,
        is_new_device: Boolean(isNewDevice),
        is_new_location: Boolean(isNewLocation),
        risk_level: riskLevel || "normal"
    };

    if (location && typeof location === "object" && location.available !== false) {
        Object.assign(row, {
            city: location.city || null,
            region: location.region || null,
            country: location.country || null,
            country_code: location.countryCode || null,
            postal: location.postal || null,
            latitude: Number.isFinite(Number(location.latitude)) ? Number(location.latitude) : null,
            longitude: Number.isFinite(Number(location.longitude)) ? Number(location.longitude) : null,
            timezone: location.timezone || null,
            isp: location.isp || null,
            organization: location.organization || null,
            asn: location.asn || null,
            network_domain: location.domain || null,
            location_source: location.source || null
        });
    }

    const { data, error } = await supabase
        .from("login_events")
        .insert([row])
        .select("id")
        .maybeSingle();

    if (error) {
        console.log("Gagal menyimpan login event:", error.message);
        return null;
    }
    return data?.id || null;
}

/**
 * Bandingkan perangkat/lokasi sekarang dengan riwayat login sukses user.
 * Dipakai untuk memutuskan apakah user biasa perlu dinotifikasi (lihat
 * aturan di sendLoginSecurityNotification).
 */
async function detectNewContext(userId, deviceFingerprint, location) {
    const { data, error } = await supabase
        .from("login_events")
        .select("device_fingerprint, city, country")
        .eq("user_id", userId)
        .eq("status", "success")
        .order("created_at", { ascending: false })
        .limit(50);

    // Tidak bisa membaca riwayat -> anggap konteks baru (fail-safe: lebih baik
    // mengirim notifikasi sekali terlalu banyak daripada melewatkan login asing).
    if (error || !data) return { isNewDevice: true, isNewLocation: true, hasHistory: false };
    if (data.length === 0) return { isNewDevice: true, isNewLocation: true, hasHistory: false };

    const knownDevices = new Set(data.map((row) => row.device_fingerprint).filter(Boolean));
    const isNewDevice = !deviceFingerprint || !knownDevices.has(deviceFingerprint);

    const currentCity = location && location.available !== false ? String(location.city || "").trim().toLowerCase() : "";
    const currentCountry = location && location.available !== false ? String(location.country || "").trim().toLowerCase() : "";
    let isNewLocation = false;
    if (currentCity || currentCountry) {
        isNewLocation = !data.some((row) => {
            const city = String(row.city || "").trim().toLowerCase();
            const country = String(row.country || "").trim().toLowerCase();
            return (currentCity && city === currentCity) || (!currentCity && currentCountry && country === currentCountry);
        });
    }

    return { isNewDevice, isNewLocation, hasHistory: true };
}

/**
 * Kirim notifikasi keamanan login.
 *
 * Aturan (lihat permintaan refactor):
 * - ADMIN/STAFF: selalu kirim (login dashboard berisiko tinggi).
 * - USER BIASA: hanya kirim kalau perangkat baru, lokasi baru, atau sinyal
 *   risiko. Login berulang dari perangkat tepercaya tidak mengirim pesan.
 */
async function sendLoginSecurityNotification(user, req, options = {}) {
    if (!user || !user.id) return { success: false, reason: "missing_user" };

    const loginContext = classifyLogin(user, options.loginContext || req?.body?.login_context);
    const ip = getClientIp(req);
    const userAgent = req?.get?.("user-agent") || req?.headers?.["user-agent"] || "";
    const deviceFingerprint = buildDeviceFingerprint(userAgent);
    const authMethod = options.authMethod || "password";
    const status = options.status || "success";
    const sessionId = options.sessionId || null;

    let location = null;
    try {
        location = await lookupIpLocation(ip);
    } catch (_) {
        location = { available: false };
    }

    const { isNewDevice, isNewLocation, hasHistory } = await detectNewContext(user.id, deviceFingerprint, location);

    // Login dashboard selalu berisiko tinggi; user biasa hanya "perlu
    // perhatian" kalau perangkat atau lokasinya belum pernah terlihat.
    const riskLevel = loginContext === "admin" ? "elevated" : (isNewDevice || isNewLocation ? "attention" : "normal");
    const shouldNotify = loginContext === "admin" || isNewDevice || isNewLocation || !hasHistory;

    const eventId = await recordLoginEvent({
        user,
        loginContext,
        authMethod,
        status,
        ip,
        userAgent,
        location,
        deviceFingerprint,
        isNewDevice,
        isNewLocation,
        sessionId,
        riskLevel
    });

    if (!shouldNotify) {
        // Catat ALASANNYA di baris audit, bukan hanya di nilai kembalian.
        //
        // Sebelum ini jalur skip kembali lebih awal dan meninggalkan
        // `notification_reason` NULL, sehingga baris "sengaja tidak
        // dinotifikasi" tidak bisa dibedakan dari baris yang prosesnya gagal
        // sebelum sempat menulis alasan. Kolom itu ada justru untuk ini, dan
        // auditor yang membuka Login Activity perlu tahu bedanya.
        if (eventId) {
            await supabase
                .from("login_events")
                .update({ notification_sent: false, notification_reason: "trusted_device" })
                .eq("id", eventId);
        }
        return { success: true, status: "skipped", reason: "trusted_device", loginContext, eventId };
    }

    const phone = user.phone || user.phone_normalized;
    if (!phone) {
        return { success: false, reason: "missing_user_phone", loginContext, eventId };
    }

    // Tautan aman: ID pendek, bukan token reset 64 karakter. Halaman
    // /security/<id> yang memvalidasi token ini di server.
    const action = await createSecurityAction({
        userId: user.id,
        loginEventId: eventId,
        purpose: "secure_account"
    });
    const securityActionUrl = action.success
        ? buildSecurityActionUrl(FRONTEND_URL, action.actionId)
        : null;

    const messagePayload = {
        user,
        timestamp: new Date(),
        location,
        userAgent,
        securityActionUrl
    };
    const message = loginContext === "admin"
        ? buildAdminLoginMessage({ ...messagePayload, ipMasked: maskIp(ip) })
        : buildUserLoginMessage(messagePayload);

    const delivery = await sendUserSecurityWhatsApp(phone, message);

    if (eventId) {
        await supabase
            .from("login_events")
            .update({
                notification_sent: Boolean(delivery?.success),
                notification_reason: delivery?.success
                    ? (loginContext === "admin" ? "admin_login" : (isNewDevice ? "new_device" : "new_location"))
                    : `delivery_failed:${delivery?.reason || "unknown"}`
            })
            .eq("id", eventId);
    }

    return { ...delivery, loginContext, eventId, isNewDevice, isNewLocation };
}

module.exports = {
    sendLoginSecurityNotification,
    classifyLogin,
    isDashboardRole,
    recordLoginEvent,
    detectNewContext
};
