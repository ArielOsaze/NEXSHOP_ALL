"use strict";

/**
 * IP geolocation is still COLLECTED IN FULL — it is simply no longer printed in the WhatsApp alert.
 *
 * UPDATED for the notification refactor. The previous version asserted that the geolocation
 * details appeared IN THE MESSAGE (`Kota: San Jose`, `Koordinat perkiraan: ...`, `ISP: ...`).
 * That is exactly what the refactor removed, so those assertions are inverted here rather than
 * deleted: the fields must still be LOOKED UP and still be available to the audit log, and must
 * NOT be in the message.
 *
 * The lookup half of this file is unchanged and still asserts every parsed field (city, region,
 * country, postal, lat/long, ISP, ASN, timezone) plus the provider fallback — because deleting the
 * lookup would have been the easy way to "pass" the new rule, and that would silently gut the
 * Login Activity page.
 */

const assert = require("assert");
const {
    buildLoginSecurityMessage,
    buildUserLoginMessage,
    buildAdminLoginMessage,
    getClientIp,
    lookupIpLocation,
    formatLocationLine
} = require("../nexshop-backend/services/userNotificationHelpers");

(async () => {
    const location = await lookupIpLocation("8.8.8.8", async () => ({
        ok: true,
        json: async () => ({
            ip: "8.8.8.8",
            success: true,
            continent: "North America",
            country: "United States",
            country_code: "US",
            region: "California",
            city: "San Jose",
            postal: "95113",
            latitude: 37.3361663,
            longitude: -121.8905913,
            connection: { asn: 15169, org: "Google LLC", isp: "Google LLC", domain: "google.com" },
            timezone: { id: "America/Los_Angeles", abbr: "PDT", utc: "-07:00" }
        })
    }));

    // ── the lookup still parses EVERY field (the audit log depends on it) ───
    assert.equal(location.city, "San Jose");
    assert.equal(location.region, "California");
    assert.equal(location.country, "United States");
    assert.equal(location.postal, "95113");
    assert.equal(location.latitude, 37.3361663);
    assert.equal(location.longitude, -121.8905913);
    assert.equal(location.isp, "Google LLC");
    assert.equal(location.asn, "AS15169");
    assert.equal(location.timezone, "America/Los_Angeles");
    assert.equal(location.domain, "google.com");

    // ── the one-line summary used by the message ────────────────────────────
    assert.equal(formatLocationLine(location), "San Jose, United States",
        "the message line is city + country only");

    // ── the message must NOT print any of it ────────────────────────────────
    const message = buildLoginSecurityMessage({
        user: { fullname: "Ariel", email: "ariel@example.com" },
        timestamp: new Date("2026-08-27T00:00:00.000Z"),
        ip: "8.8.8.8",
        location,
        userAgent: "Mozilla/5.0 Chrome/139 Windows",
        securityActionUrl: "https://nexshop.cloud/security/AbCdEf123456GhIj"
    });

    // present: the human-readable summary
    assert.match(message, /San Jose, United States/);

    // absent: every field the old message used to print
    assert.doesNotMatch(message, /Kota:/, "no 'Kota:' line");
    assert.doesNotMatch(message, /Wilayah:/, "no 'Wilayah:' line");
    assert.doesNotMatch(message, /Kode pos:/, "no postcode line");
    assert.doesNotMatch(message, /Koordinat perkiraan:/, "no coordinates line");
    assert.doesNotMatch(message, /37\.3361663/, "no latitude");
    assert.doesNotMatch(message, /-121\.8905913/, "no longitude");
    assert.doesNotMatch(message, /google\.com\/maps/, "no maps URL");
    assert.doesNotMatch(message, /ISP:/, "no ISP line");
    assert.doesNotMatch(message, /Google LLC/, "no ISP value");
    assert.doesNotMatch(message, /ASN:/, "no ASN line");
    assert.doesNotMatch(message, /AS15169/, "no ASN value");
    assert.doesNotMatch(message, /Zona waktu:/, "no timezone line");
    assert.doesNotMatch(message, /America\/Los_Angeles/, "no timezone value");
    assert.doesNotMatch(message, /google\.com/, "no network domain");
    assert.doesNotMatch(message, /bukan GPS presisi/i, "no geolocation disclaimer paragraph");
    assert.doesNotMatch(message, /California/, "no region");

    // ── the same holds for BOTH explicit templates ──────────────────────────
    const admin = buildAdminLoginMessage({
        user: { fullname: "Ariel", email: "ariel@example.com", role: "admin" },
        timestamp: new Date("2026-08-27T00:00:00.000Z"),
        ipMasked: "8.8.8.xxx",
        location,
        userAgent: "Mozilla/5.0 Chrome/139 Windows",
        securityActionUrl: "https://nexshop.cloud/security/AbCdEf123456GhIj"
    });
    assert.match(admin, /8\.8\.8\.xxx/, "admin sees the masked ip");
    for (const needle of ["Kota:", "Wilayah:", "Kode pos:", "Koordinat", "ISP:", "ASN:", "Zona waktu:", "google.com/maps"]) {
        assert.ok(!admin.includes(needle), `admin message must not contain "${needle}"`);
    }

    const customer = buildUserLoginMessage({
        user: { fullname: "Ariel", email: "ariel@example.com", role: "user" },
        timestamp: new Date("2026-08-27T00:00:00.000Z"),
        location,
        userAgent: "Mozilla/5.0 Chrome/139 Windows",
        securityActionUrl: "https://nexshop.cloud/security/AbCdEf123456GhIj"
    });
    assert.doesNotMatch(customer, /8\.8\.8/, "customer sees no ip at all");
    for (const needle of ["Kota:", "Wilayah:", "Kode pos:", "Koordinat", "ISP:", "ASN:", "Zona waktu:"]) {
        assert.ok(!customer.includes(needle), `customer message must not contain "${needle}"`);
    }

    // ── the client IP is still read from req.ip, never from a spoofable header ──
    assert.equal(getClientIp({ ip: "203.0.113.10", headers: { "x-forwarded-for": "1.1.1.1" } }), "203.0.113.10");

    // ── provider fallback still works ───────────────────────────────────────
    let fallbackCalls = 0;
    const fallbackLocation = await lookupIpLocation("1.1.1.1", async () => {
        fallbackCalls += 1;
        if (fallbackCalls === 1) return { ok: false, json: async () => ({}) };
        return {
            ok: true,
            json: async () => ({ city: "Sydney", region: "New South Wales", country_name: "Australia", country_code: "AU", latitude: -33.859336, longitude: 151.203624, timezone: "Australia/Sydney", utc_offset: "+1000", asn: "AS13335", org: "Cloudflare, Inc." })
        };
    });
    assert.equal(fallbackLocation.source, "ipapi.co");
    assert.equal(fallbackLocation.city, "Sydney");
    assert.equal(fallbackLocation.asn, "AS13335");

    // ── an unavailable location degrades instead of throwing ────────────────
    assert.equal(formatLocationLine({ available: false }), "Tidak terdeteksi");
    assert.equal(formatLocationLine(null), "Tidak terdeteksi");

    console.log("sim36_ip_location_detail: passed");
})().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
