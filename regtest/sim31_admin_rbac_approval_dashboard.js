"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");
const auth = read("nexshop-backend/controllers/authController.js");
const notification = read("nexshop-backend/services/userNotificationHelpers.js");
const settingsRoutes = read("nexshop-backend/routes/settingsRoutes.js");
const uploadRoutes = read("nexshop-backend/routes/uploadRoutes.js");
const musicRoutes = read("nexshop-backend/routes/musicRoutes.js");
const server = read("nexshop-backend/server.js");
const dashboard = read("nexshop-frontend/admin/dashboard.html");
const dashboardJs = read("nexshop-frontend/admin/js/dashboard.js");
const approvalController = read("nexshop-backend/controllers/adminApprovalController.js");
const approvalService = require("../nexshop-backend/services/adminApprovalService");

// Notifikasi login admin/staff harus dipisah dari notifikasi login user biasa.
//
// Assertion lama mencari teks persis "Peringatan Login Dashboard Admin NexShop"
// dan baris "Email: ...". Keduanya sudah tidak ada: commit be72373 memecah
// template per audiens (buildAdminLoginMessage / buildUserLoginMessage) dan
// sengaja BERHENTI mencantumkan email di dalam pesan, supaya detail teknis
// hanya hidup di tabel login_events untuk audit.
//
// Karena itu yang diperiksa sekarang adalah sifat yang memang dikontrakkan —
// ada template khusus admin, dan template user tidak dipakai untuk admin —
// bukan kalimat yang kebetulan dipilih saat itu.
assert.match(notification, /function buildAdminLoginMessage/, "template notifikasi admin harus ada");
assert.match(notification, /function buildUserLoginMessage/, "template notifikasi user harus ada");
assert.match(notification, /loginContext === "admin"[\s\S]{0,200}buildAdminLoginMessage/, "loginContext admin harus memilih template admin");
assert.match(notification, /buildUserLoginMessage\(\{ user, timestamp, location, userAgent, securityActionUrl \}\)/, "loginContext non-admin harus memilih template user");
// Label scope ikut peran: staff tidak boleh menerima pesan "Dashboard Admin".
assert.match(notification, /role === "staff" \? "Dashboard Staff" : "Dashboard Admin"/, "label scope harus mengikuti peran");
// Email tidak boleh dipantulkan kembali ke pesan (dulu dicantumkan).
assert.doesNotMatch(notification, /Email:\s*`?\$\{safeEmail\}/i, "email tidak boleh dicantumkan di pesan notifikasi login");
assert.match(auth, /login_context/);
assert.match(auth, /requestedLoginContext/);
assert.match(auth, /referer/);
assert.match(auth, /request dari halaman \/admin\/login/);
assert.match(auth, /loginContext === "admin"[\s\S]{0,180}includes\(user\.role\)/);
assert.doesNotMatch(auth, /loginContext === "user"[\s\S]{0,180}includes\(user\.role\)/, "admin/staff tetap boleh login web utama");

assert.ok(fs.existsSync(path.join(root, "nexshop-backend/migrations/019_create_admin_approval_requests.sql")), "migration approval harus tersedia");
assert.ok(fs.existsSync(path.join(root, "nexshop-backend/routes/adminApprovalRoutes.js")), "route approval harus tersedia");
assert.ok(fs.existsSync(path.join(root, "nexshop-backend/controllers/adminApprovalController.js")), "controller approval harus tersedia");
assert.ok(fs.existsSync(path.join(root, "nexshop-backend/services/adminApprovalService.js")), "service approval harus tersedia");

assert.match(settingsRoutes, /superAdminMiddleware.*settingsController\.setupAdminPin|settingsController\.setupAdminPin.*superAdminMiddleware/);
assert.match(settingsRoutes, /superAdminMiddleware.*settingsController\.changeAdminPin|settingsController\.changeAdminPin.*superAdminMiddleware/);
assert.match(uploadRoutes, /sensitiveImageAuth/);
assert.match(uploadRoutes, /router\.post\("\/audio", authMiddleware, superAdminMiddleware/);
assert.match(musicRoutes, /router\.post\("\/", authMiddleware, superAdminMiddleware/);
assert.match(server, /app\.use\("\/api\/admin\/approvals", adminApprovalRoutes\)/);
assert.match(dashboard, /data-view="approvals"/);
assert.match(dashboard, /view-approvals/);
assert.match(dashboard, /sidebar-dashboard-link/);
assert.match(dashboardJs, /\/admin\/approvals/);
assert.match(dashboardJs, /submitStoreSettingsApproval|requestStoreSettingsApproval/);
assert.match(approvalController, /reviewer: request\.reviewed_by/);
assert.doesNotMatch(approvalController, /reviewer: request\.reviewer_id/, "approval harus memakai kolom DB reviewed_by");

const normalized = approvalService.normalizeStoreSettingsPayload({ store_name: "Toko Baru", security_pin: "[REDACTED]", api_key: "[REDACTED]" });
assert.deepStrictEqual(normalized, { store_name: "Toko Baru" }, "payload approval tidak boleh membawa secret/arbitrary field");
assert.throws(() => approvalService.normalizeStoreSettingsPayload({ security_pin: "[REDACTED]" }), /Tidak ada perubahan/);

console.log("sim31_admin_rbac_approval_dashboard: passed");
