"use strict";

/**
 * Login notification: the admin/staff template and the customer template are SEPARATE.
 *
 * UPDATED for the notification refactor. The old assertions in this file described the previous
 * behaviour, which the refactor was asked to change:
 *
 *   before: "🔐 *Peringatan Login Web Utama NexShop*" / "🔐 *Peringatan Login Dashboard Admin NexShop*"
 *   after : "🔐 *Login Baru ke Akun NexShop*"        / "🔐 *Login Baru ke Dashboard Admin NexShop*"
 *
 * The INVARIANT this file exists to protect has not changed and is still asserted below: the two
 * audiences must never receive the same template, and a customer must never be told about the admin
 * dashboard. The wording was replaced rather than dropped, so a future edit that collapses the two
 * templates back into one still fails here.
 *
 * Newly asserted (the point of the refactor): the technical metadata that used to be printed —
 * ISP, ASN, organisation, coordinates, maps URL, postcode, timezone, network domain, raw
 * user-agent, and the full reset token — must NOT appear in either message, while the audit log
 * keeps all of it.
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const helper = require(path.join(root, "nexshop-backend/services/userNotificationHelpers"));
const service = fs.readFileSync(path.join(root, "nexshop-backend/services/loginSecurityNotificationService.js"), "utf8").replace(/\r\n/g, "\n");
const auth = fs.readFileSync(path.join(root, "nexshop-backend/controllers/authController.js"), "utf8").replace(/\r\n/g, "\n");
const publicScript = fs.readFileSync(path.join(root, "nexshop-frontend/script.js"), "utf8").replace(/\r\n/g, "\n");
const adminScript = fs.readFileSync(path.join(root, "nexshop-frontend/admin/js/login.js"), "utf8").replace(/\r\n/g, "\n");

// A RICH location: every field the old message printed is populated, so the leak assertions below
// cannot pass by accident on an empty object.
const location = {
    available: true,
    city: "Jakarta",
    region: "DKI Jakarta",
    country: "Indonesia",
    countryCode: "ID",
    postal: "10110",
    latitude: -6.2088,
    longitude: 106.8456,
    mapUrl: "https://www.google.com/maps?q=-6.2088,106.8456",
    isp: "PT Telkom Indonesia",
    organization: "Telkomsel",
    asn: "AS7713",
    domain: "telkom.net.id",
    timezone: "Asia/Jakarta",
    timezoneUtc: "+07:00"
};

const common = {
    user: { fullname: "Ariel", email: "ariel@example.com", role: "admin" },
    timestamp: new Date("2026-08-27T00:00:00.000Z"),
    ip: "203.0.113.10",
    location,
    userAgent: "Mozilla/5.0 Chrome/139 Windows",
    securityActionUrl: "https://nexshop.cloud/security/AbCdEf123456GhIj"
};

const webMessage = helper.buildLoginSecurityMessage({ ...common, loginContext: "user" });
const dashboardMessage = helper.buildLoginSecurityMessage({ ...common, loginContext: "admin" });

// ── the invariant that must never change: two audiences, two templates ──────
assert.notEqual(webMessage, dashboardMessage, "customer and admin must not receive the same message");
assert.match(webMessage, /Login Baru ke Akun NexShop/, "customer template header");
assert.match(dashboardMessage, /Login Baru ke Dashboard Admin NexShop/, "admin template header");

assert.doesNotMatch(webMessage, /Dashboard Admin NexShop/i, "a customer is never told about the admin dashboard");
assert.doesNotMatch(webMessage, /Dashboard Staff NexShop/i, "a customer is never told about the staff dashboard");
assert.match(dashboardMessage, /Dashboard Admin NexShop/i, "the admin message names the admin dashboard");
assert.doesNotMatch(dashboardMessage, /Login Baru ke Akun NexShop/, "the admin does not get the customer header");

// Neither template may leak the internal "context" marker into the copy.
assert.doesNotMatch(webMessage, /Konteks:/i);
assert.doesNotMatch(dashboardMessage, /Konteks:/i);

// ── the refactor's core requirement: no technical metadata in the message ───
const FORBIDDEN = [
    ["ISP", "PT Telkom Indonesia"],
    ["organisation", "Telkomsel"],
    ["ASN", "AS7713"],
    ["latitude", "-6.2088"],
    ["longitude", "106.8456"],
    ["maps URL", "google.com/maps"],
    ["postcode", "10110"],
    ["timezone", "Asia/Jakarta"],
    ["network domain", "telkom.net.id"],
    ["raw user-agent", "Mozilla/5.0"],
    ["region", "DKI Jakarta"]
];
for (const [label, needle] of FORBIDDEN) {
    assert.doesNotMatch(webMessage, new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
        `customer message must not contain the ${label}`);
    assert.doesNotMatch(dashboardMessage, new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
        `admin message must not contain the ${label}`);
}

// IP: masked for admin, absent entirely for the customer.
assert.match(dashboardMessage, /203\.0\.113\.xxx/, "admin sees the MASKED ip");
assert.doesNotMatch(dashboardMessage, /203\.0\.113\.10\b/, "admin never sees the full ip");
assert.doesNotMatch(webMessage, /203\.0\.113/, "customer sees no ip at all");

// Security link: short id, never the long reset token.
assert.match(webMessage, /https:\/\/nexshop\.cloud\/security\/[A-Za-z0-9_-]+/, "customer gets the short security link");
assert.match(dashboardMessage, /https:\/\/nexshop\.cloud\/security\/[A-Za-z0-9_-]+/, "admin gets the short security link");
assert.doesNotMatch(webMessage, /#\/reset-password\?token=/, "customer message carries no reset-token URL");
assert.doesNotMatch(dashboardMessage, /#\/reset-password\?token=/, "admin message carries no reset-token URL");

// What BOTH messages still must contain, or the alert is useless.
for (const [label, message] of [["customer", webMessage], ["admin", dashboardMessage]]) {
    assert.match(message, /Perangkat:/, `${label} message states the device`);
    assert.match(message, /Lokasi:/, `${label} message states the location`);
    assert.match(message, /Waktu:/, `${label} message states the time`);
    assert.match(message, /Amankan Akun/, `${label} message offers the secure-account action`);
}

// ── classification is driven by the ROLE, from the database ────────────────
assert.match(service, /function classifyLogin/, "the service classifies the login");
assert.match(service, /rolesFor\("dashboard"\)/, "the dashboard roles come from the role helper, not a hardcoded list");
assert.match(service, /classifyLogin\(user, options\.loginContext/, "classification reads the user's role first");
assert.match(service, /buildAdminLoginMessage/, "the admin template is selected explicitly");
assert.match(service, /buildUserLoginMessage/, "the customer template is selected explicitly");

// The controller must pass the auth method through, so Google logins are distinguishable.
assert.match(auth, /sendLoginSecurityNotification\(user, req, \{ loginContext, authMethod: "password" \}\)/);
assert.match(auth, /sendLoginSecurityNotification\(outcome\.user, req, \{ loginContext: googleLoginContext, authMethod: "google" \}\)/);
assert.match(publicScript, /login_context: "user"/);
assert.match(adminScript, /login_context: "admin"/);

console.log("sim37_login_notification_context_separation: passed");
