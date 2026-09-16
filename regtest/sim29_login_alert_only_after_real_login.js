const assert = require("assert");
const fs = require("fs");
const auth = fs.readFileSync(require.resolve("../nexshop-backend/controllers/authController.js"), "utf8").replace(/\r\n/g, "\n");

const loginStart = auth.indexOf("exports.login =");
const googleStart = auth.indexOf("exports.googleCallback =");
const login = auth.slice(loginStart, googleStart);
const google = auth.slice(googleStart, auth.indexOf("exports.googleExchange =", googleStart));

assert.match(login, /const session = issueUserSession\(user\);[\s\S]*res\.json\(\{ message: "Login berhasil"/);
// UPDATED for the notification refactor: the call sites now pass `authMethod` through so the audit
// log can distinguish a password login from a Google one. The INVARIANT this file exists to protect
// is unchanged — an alert is sent only after a REAL login, never on an account-link flow — so the
// expected strings are updated rather than the assertions removed.
assert.match(login, /res\.json\(\{ message: "Login berhasil"[\s\S]*sendLoginSecurityNotification\(user, req, \{ loginContext, authMethod: "password" \}\)/);
assert.match(google, /if \(state\.action === "login"\) \{[\s\S]*sendLoginSecurityNotification\(outcome\.user, req, \{ loginContext: googleLoginContext, authMethod: "google" \}\)/);
assert.doesNotMatch(google, /if \(state\.action === "link"\)[\s\S]*sendLoginSecurityNotification/);

console.log("sim29_login_alert_only_after_real_login: passed");
