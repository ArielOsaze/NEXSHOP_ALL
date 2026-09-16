const net = require("net");

function resolveUserDisplayName(user = {}) {
    const fullname = typeof user.fullname === "string" ? user.fullname.trim() : "";
    const genericNames = new Set(["pelanggan", "customer", "pengguna", "pengguna nexshop", "kak", "-"]);
    if (fullname && !genericNames.has(fullname.toLowerCase()) && !/^(player|user|pelanggan)\b/i.test(fullname)) return fullname.slice(0, 100);

    const email = typeof user.email === "string" ? user.email.trim() : "";
    const localPart = email.split("@", 1)[0].trim();
    return localPart || "Pengguna NexShop";
}

function formatWibTimestamp(date = new Date()) {
    const parts = new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${values.day} ${values.month} ${values.year} ${values.hour}:${values.minute}:${values.second} WIB`;
}

function describeUserAgent(userAgent = "") {
    const value = String(userAgent || "");
    let browser = "Browser tidak dikenal";
    if (/Edg\//i.test(value)) browser = "Microsoft Edge";
    else if (/OPR\//i.test(value)) browser = "Opera";
    else if (/Chrome\//i.test(value)) browser = "Google Chrome";
    else if (/Firefox\//i.test(value)) browser = "Mozilla Firefox";
    else if (/Safari\//i.test(value)) browser = "Safari";

    let os = "perangkat tidak dikenal";
    if (/Windows NT/i.test(value)) os = "Windows";
    else if (/Android/i.test(value)) os = "Android";
    else if (/(iPhone|iPad|iPod)/i.test(value)) os = "iOS";
    else if (/Mac OS X/i.test(value)) os = "macOS";
    else if (/Linux/i.test(value)) os = "Linux";

    return `${browser} (${os})`;
}

// Bagian browser & OS terpisah, dipakai kolom-kolom tabel login_events dan
// template notifikasi versi ringkas (yang tidak lagi memuat user agent mentah).
function describeUserAgentParts(userAgent = "") {
    const value = String(userAgent || "");
    let browser = "Browser tidak dikenal";
    if (/Edg\//i.test(value)) browser = "Microsoft Edge";
    else if (/OPR\//i.test(value)) browser = "Opera";
    else if (/Chrome\//i.test(value)) browser = "Google Chrome";
    else if (/Firefox\//i.test(value)) browser = "Mozilla Firefox";
    else if (/Safari\//i.test(value)) browser = "Safari";

    let os = "perangkat tidak dikenal";
    if (/Windows NT/i.test(value)) os = "Windows";
    else if (/Android/i.test(value)) os = "Android";
    else if (/(iPhone|iPad|iPod)/i.test(value)) os = "iOS";
    else if (/Mac OS X/i.test(value)) os = "macOS";
    else if (/Linux/i.test(value)) os = "Linux";

    let deviceType = "Desktop";
    if (/iPad|Tablet/i.test(value)) deviceType = "Tablet";
    else if (/Mobile|Android|iPhone|iPod/i.test(value)) deviceType = "Mobile";
    else if (/Bot|crawler|spider/i.test(value)) deviceType = "Bot";

    return { browser, os, deviceType };
}

// "Google Chrome — Windows" untuk notifikasi admin, atau "Google Chrome di
// Android" untuk user biasa. Tidak pernah memuat string user agent mentah.
function describeDeviceLabel(userAgent = "", { withOs = true } = {}) {
    const { browser, os } = describeUserAgentParts(userAgent);
    return withOs ? `${browser} — ${os}` : browser;
}

// Sidik jari perangkat sederhana (bukan fingerprint invasif): kombinasi
// browser+OS+platform. Dipakai untuk mendeteksi "perangkat baru" supaya user
// biasa tidak dinotifikasi tiap kali login dari HP yang sama.
function buildDeviceFingerprint(userAgent = "") {
    const { browser, os, deviceType } = describeUserAgentParts(userAgent);
    return `${browser}|${os}|${deviceType}`.toLowerCase();
}

// "182.9.2.xxx" — versi aman untuk ditampilkan di pesan. IPv4: dua oktet
// pertama + oktet ketiga dibiarkan, oktet terakhir ditopeng. IPv6: hanya
// prefix yang ditampilkan.
function maskIp(ip) {
    const value = cleanClientIp(ip);
    if (!value || value === "tidak tersedia") return "tidak tersedia";
    if (value.includes(":")) {
        const groups = value.split(":").filter(Boolean);
        return `${groups.slice(0, 2).join(":")}:xxxx`;
    }
    const octets = value.split(".");
    if (octets.length !== 4) return value;
    return `${octets[0]}.${octets[1]}.${octets[2]}.xxx`;
}

// Rangkuman lokasi satu baris untuk pesan WhatsApp: "Jakarta, Indonesia".
// Tidak ada koordinat, kode pos, zona waktu, ISP, atau tautan peta di sini —
// itu semua tetap tersimpan di tabel login_events untuk audit.
function formatLocationLine(location) {
    if (typeof location === "string") return safeNotificationField(location, "Tidak terdeteksi");
    if (!location || location.available === false) return "Tidak terdeteksi";
    const city = location.city ? safeNotificationField(location.city, "", 60) : "";
    const country = location.country ? safeNotificationField(location.country, "", 60) : "";
    const parts = [city, country].filter(Boolean);
    return parts.length ? parts.join(", ") : "Tidak terdeteksi";
}

function safeNotificationField(value, fallback = "tidak tersedia", maxLength = 140) {
    const text = String(value ?? "").replace(/[\r\n]+/g, " ").trim();
    return text ? text.slice(0, maxLength) : fallback;
}

function validCoordinate(value) {
    const number = Number(value);
    return Number.isFinite(number) && Math.abs(number) <= 180 ? number : null;
}

function formatLocationDetails(location) {
    if (typeof location === "string") {
        return [`Lokasi IP (perkiraan): ${safeNotificationField(location)}`];
    }
    if (!location || location.available === false) {
        return ["Lokasi IP: Tidak berhasil dipetakan dari IP ini."];
    }

    const city = safeNotificationField(location.city);
    const region = safeNotificationField(location.region);
    const country = safeNotificationField(location.country);
    const countryCode = location.countryCode ? ` (${safeNotificationField(location.countryCode, "", 8)})` : "";
    const coordinates = [location.latitude, location.longitude].every((value) => Number.isFinite(Number(value)))
        ? `${Number(location.latitude)}, ${Number(location.longitude)}`
        : "tidak tersedia";
    const lines = [
        "Lokasi IP (perkiraan):",
        `Kota: ${city}`,
        `Wilayah: ${region}`,
        `Negara: ${country}${countryCode}`,
        `Kode pos: ${safeNotificationField(location.postal)}`,
        `Koordinat perkiraan: ${coordinates}`
    ];
    if (location.mapUrl) lines.push(`Peta: ${safeNotificationField(location.mapUrl, "", 240)}`);
    lines.push(`ISP: ${safeNotificationField(location.isp)}`);
    lines.push(`Organisasi: ${safeNotificationField(location.organization)}`);
    lines.push(`ASN: ${safeNotificationField(location.asn)}`);
    lines.push(`Domain jaringan: ${safeNotificationField(location.domain)}`);
    lines.push(`Zona waktu: ${safeNotificationField(location.timezone)}${location.timezoneUtc ? ` (${safeNotificationField(location.timezoneUtc, "", 12)})` : ""}`);
    lines.push("Catatan: lokasi berbasis geolokasi IP, bukan GPS presisi; VPN, proxy, dan jaringan seluler dapat membuatnya meleset.");
    return lines;
}

// ===========================================================
// TEMPLATE NOTIFIKASI LOGIN (RINGKAS)
//
// Aturan yang dijaga di sini:
// - Dua template TERPISAH: admin/staff vs user biasa. Bukan satu template
//   dengan cabang teks.
// - TIDAK ada ISP, ASN, organisasi, koordinat, tautan peta, kode pos, zona
//   waktu, domain jaringan, atau user agent mentah di pesan. Semua itu tetap
//   tersimpan di tabel login_events untuk audit internal.
// - IP di admin ditampilkan bertopeng; di pesan user biasa IP tidak
//   ditampilkan sama sekali.
// - Tautan aman memakai ID pendek (lihat securityActionService), bukan token
//   reset 64 karakter.
// ===========================================================

function buildAdminLoginMessage({ user, timestamp, ipMasked, location, userAgent, securityActionUrl }) {
    const name = resolveUserDisplayName(user);
    const role = String(user?.role || "").trim().toLowerCase();
    const scopeLabel = role === "staff" ? "Dashboard Staff" : "Dashboard Admin";
    return [
        `🔐 *Login Baru ke ${scopeLabel} NexShop*`,
        "",
        `Halo ${name}, kami mendeteksi login baru ke ${scopeLabel} NexShop.`,
        "",
        "*Detail Login*",
        `• Perangkat: ${describeDeviceLabel(userAgent)}`,
        `• Lokasi: ${formatLocationLine(location)}`,
        `• IP: ${safeNotificationField(ipMasked, "tidak tersedia", 60)}`,
        `• Waktu: ${formatWibTimestamp(timestamp)}`,
        "",
        "Jika ini Anda, abaikan pesan ini.",
        "",
        "Jika bukan Anda, segera amankan akun melalui tautan berikut:",
        "",
        "🔒 Amankan Akun",
        String(securityActionUrl || "Tautan keamanan tidak tersedia.")
    ].join("\n");
}

function buildUserLoginMessage({ user, timestamp, location, userAgent, securityActionUrl }) {
    const name = resolveUserDisplayName(user);
    return [
        "🔐 *Login Baru ke Akun NexShop*",
        "",
        `Halo ${name}, akun NexShop Anda baru saja digunakan untuk login.`,
        "",
        "*Detail Login*",
        `• Perangkat: ${describeDeviceLabel(userAgent, { withOs: false })}`,
        `• Lokasi: ${formatLocationLine(location)}`,
        `• Waktu: ${formatWibTimestamp(timestamp)}`,
        "",
        "Jika ini Anda, tidak perlu melakukan apa pun.",
        "",
        "Jika bukan Anda:",
        "",
        "🔒 Amankan Akun",
        String(securityActionUrl || "Tautan keamanan tidak tersedia.")
    ].join("\n");
}

// buildLoginSecurityMessage tetap diekspor sebagai pemilih template supaya
// pemanggil lama tidak pecah, tetapi sekarang SELALU memilih salah satu dari
// dua template ringkas di atas berdasarkan loginContext hasil klasifikasi
// backend (lihat loginSecurityNotificationService.resolveLoginContext).
function buildLoginSecurityMessage({ user, loginContext = "user", timestamp, ip, ipMasked, location, userAgent, securityActionUrl }) {
    const masked = ipMasked || maskIp(ip);
    if (loginContext === "admin") {
        return buildAdminLoginMessage({ user, timestamp, ipMasked: masked, location, userAgent, securityActionUrl });
    }
    return buildUserLoginMessage({ user, timestamp, location, userAgent, securityActionUrl });
}

function cleanClientIp(value) {
    return String(value || "").trim().replace(/^::ffff:/, "");
}

function getClientIp(req = {}) {
    // Express sudah memvalidasi satu lapis Nginx melalui trust proxy di server.js.
    // Jangan memakai X-Forwarded-For mentah karena header itu dapat dipalsukan client.
    return cleanClientIp(req.ip || req.socket?.remoteAddress || req.connection?.remoteAddress) || "tidak tersedia";
}

function isPublicIp(ip) {
    if (!net.isIP(ip)) return false;
    if (ip === "127.0.0.1" || ip === "::1" || ip.startsWith("10.") || ip.startsWith("192.168.") || ip.startsWith("169.254.")) return false;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return false;
    if (ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("fe80:")) return false;
    return true;
}

function normalizeIpLocation(data, source) {
    if (!data || data.success === false || data.status === "fail") return null;
    const connection = data.connection || {};
    const latitude = validCoordinate(data.latitude);
    const longitude = validCoordinate(data.longitude);
    const country = data.country || data.country_name;
    const countryCode = data.country_code || data.countryCode;
    const timezone = typeof data.timezone === "string" ? data.timezone : data.timezone?.id;
    const timezoneUtc = typeof data.timezone === "object" ? data.timezone.utc : data.utc_offset;
    const asnRaw = connection.asn || data.asn;
    const asn = asnRaw ? (String(asnRaw).toUpperCase().startsWith("AS") ? String(asnRaw).toUpperCase() : `AS${asnRaw}`) : "";
    if (!data.city && !data.region && !country && latitude === null && longitude === null) return null;
    return {
        available: true,
        source,
        city: data.city,
        region: data.region,
        country,
        countryCode,
        postal: data.postal,
        latitude,
        longitude,
        mapUrl: latitude !== null && longitude !== null ? `https://www.google.com/maps?q=${latitude},${longitude}` : "",
        isp: connection.isp || data.org,
        organization: connection.org || data.org,
        asn,
        domain: connection.domain,
        timezone,
        timezoneUtc
    };
}

async function lookupIpLocation(ip, fetchImpl = global.fetch) {
    if (!isPublicIp(ip) || typeof fetchImpl !== "function") return "Lokasi jaringan lokal/tidak tersedia";
    const providers = [
        [`https://ipwho.is/${encodeURIComponent(ip)}`, "ipwho.is"],
        [`https://ipapi.co/${encodeURIComponent(ip)}/json/`, "ipapi.co"]
    ];
    for (const [url, source] of providers) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1500);
        try {
            const response = await fetchImpl(url, {
                signal: controller.signal,
                headers: { "User-Agent": "NexShop-Security-Alert/1.0" }
            });
            if (!response.ok) continue;
            const location = normalizeIpLocation(await response.json(), source);
            if (location) return location;
        } catch (_) {
            // Provider geolocation tidak boleh menggagalkan login/notifikasi.
        } finally {
            clearTimeout(timer);
        }
    }
    return { available: false };
}

module.exports = {
    resolveUserDisplayName,
    formatWibTimestamp,
    describeUserAgent,
    describeUserAgentParts,
    describeDeviceLabel,
    buildDeviceFingerprint,
    maskIp,
    formatLocationLine,
    buildLoginSecurityMessage,
    buildAdminLoginMessage,
    buildUserLoginMessage,
    getClientIp,
    lookupIpLocation,
    isPublicIp
};
