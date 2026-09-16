const assert = require("assert");
const {
    resolveUserDisplayName,
    formatWibTimestamp,
    describeUserAgent,
    buildLoginSecurityMessage
} = require("../nexshop-backend/services/userNotificationHelpers");

assert.equal(resolveUserDisplayName({ fullname: "  Ariel Osaze  ", email: "ariel@example.com" }), "Ariel Osaze");
assert.equal(resolveUserDisplayName({ fullname: "", email: "ariel.osaze@gmail.com" }), "ariel.osaze");
assert.equal(resolveUserDisplayName({ fullname: "Player 123456", email: "ariel.osaze@gmail.com" }), "ariel.osaze");
assert.equal(resolveUserDisplayName({ fullname: null, email: "" }), "Pengguna NexShop");

const timestamp = formatWibTimestamp(new Date("2026-08-26T06:07:08.000Z"));
assert.match(timestamp, /13:07:08 WIB/);
assert.match(timestamp, /26 Agustus 2026/);

const browser = describeUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/139.0.0.0 Safari/537.36");
assert.match(browser, /Chrome/);
assert.match(browser, /Windows/);

/* ---------------------------------------------------------------------------
 * UPDATED for the notification refactor.
 *
 * The previous version of this block asserted the OLD message: the full IP in the body, a
 * `#/reset-password?token=...` URL, a `*Lokasi Login*` section with coordinates, and a
 * `*Peringatan Login Web Utama NexShop*` header. Every one of those was removed deliberately, so
 * asserting them now would be asserting the bug. The replacements below pin the NEW contract and
 * keep the parts of the old one that are still true.
 * ------------------------------------------------------------------------- */
const RICH_LOCATION = {
    available: true,
    city: "Jakarta", region: "DKI Jakarta", country: "Indonesia", countryCode: "ID",
    postal: "10110", latitude: -6.2088, longitude: 106.8456,
    mapUrl: "https://www.google.com/maps?q=-6.2088,106.8456",
    isp: "PT Telkom Indonesia", organization: "Telkomsel", asn: "AS7713",
    domain: "telkom.net.id", timezone: "Asia/Jakarta", timezoneUtc: "+07:00"
};
const SHORT_LINK = "https://nexshop.cloud/security/AbCdEf123456GhIj";

const message = buildLoginSecurityMessage({
    user: { fullname: "", email: "ariel.osaze@gmail.com" },
    timestamp: new Date("2026-08-26T06:07:08.000Z"),
    ip: "203.0.113.10",
    location: RICH_LOCATION,
    userAgent: "Mozilla/5.0 Chrome/139 Windows",
    securityActionUrl: SHORT_LINK
});

// still true: identity, time, location summary, device
assert.match(message, /ariel\.osaze/);
assert.match(message, /26 Agustus 2026 13:07:08 WIB/);
assert.match(message, /Jakarta, Indonesia/);
assert.match(message, /Chrome/);
assert.match(message, /\*Detail Login\*/);
assert.match(message, /Jika ini Anda/i);
assert.match(message, /Amankan Akun/);
assert.match(message, new RegExp(SHORT_LINK.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));

// CHANGED: the customer message is the new header, not the old one
assert.match(message, /Login Baru ke Akun NexShop/);
assert.doesNotMatch(message, /Peringatan Login Web Utama NexShop/);

// CHANGED: no IP for a customer, no reset-token URL, no technical metadata
assert.doesNotMatch(message, /203\.0\.113/, "customer message must not show the ip");
assert.doesNotMatch(message, /#\/reset-password\?token=/, "no reset-token URL");
assert.doesNotMatch(message, /\*Lokasi Login\*/, "the verbose location section is gone");
assert.doesNotMatch(message, /ISP|ASN|Koordinat|Kode pos|Zona waktu/i, "no technical metadata");
assert.doesNotMatch(message, /PT Telkom Indonesia|Telkomsel|AS7713|telkom\.net\.id/);
assert.doesNotMatch(message, /Konteks:/i);

const adminMessage = buildLoginSecurityMessage({
    user: { fullname: "Ariel Admin", email: "admin@nexshop.com", role: "admin" },
    loginContext: "admin",
    timestamp: new Date("2026-08-26T06:07:08.000Z"),
    ip: "203.0.113.10",
    location: RICH_LOCATION,
    userAgent: "Mozilla/5.0 Chrome/139 Windows",
    securityActionUrl: SHORT_LINK
});
// CHANGED: the new admin header, and the admin DOES see a masked ip
assert.match(adminMessage, /Login Baru ke Dashboard Admin NexShop/);
assert.match(adminMessage, /Dashboard Admin NexShop/);
assert.match(adminMessage, /203\.0\.113\.xxx/, "admin sees the MASKED ip");
assert.doesNotMatch(adminMessage, /203\.0\.113\.10\b/, "admin never sees the full ip");
assert.doesNotMatch(adminMessage, /PT Telkom Indonesia|AS7713|Koordinat|Kode pos/i);
assert.doesNotMatch(adminMessage, /Login Baru ke Akun NexShop/, "admin does not get the customer header");
assert.notEqual(adminMessage, message, "the two audiences get different messages");

const staffMessage = buildLoginSecurityMessage({
    user: { fullname: "Staff NexShop", email: "staff@nexshop.com", role: "staff" },
    loginContext: "admin",
    timestamp: new Date("2026-08-26T06:07:08.000Z"),
    ip: "203.0.113.11",
    location: RICH_LOCATION,
    userAgent: "Mozilla/5.0 Firefox/140 Windows",
    securityActionUrl: SHORT_LINK
});
assert.match(staffMessage, /Login Baru ke Dashboard Staff NexShop/);
assert.match(staffMessage, /Dashboard Staff NexShop/);
assert.match(staffMessage, /203\.0\.113\.xxx/);

const fs = require("fs");
const walletControllerSource = fs.readFileSync(require.resolve("../nexshop-backend/controllers/walletController"), "utf8");
assert.match(walletControllerSource, /notify\("wallet"/);
assert.match(walletControllerSource, /sendUserWhatsApp\(/);
assert.match(walletControllerSource, /email: buyerEmail/);

console.log("sim23_user_notifications_security: passed");
