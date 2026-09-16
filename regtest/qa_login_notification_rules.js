/**
 * Notification RULES and the full send path, with a stubbed database and a captured WhatsApp call.
 *
 * WHAT THIS PROVES (brief section 7, "Notification Rules")
 *   * ADMIN/STAFF  -> notified on EVERY new login session.
 *   * NORMAL USER  -> notified only when the device, the location, or the session fingerprint is
 *                     new; a repeat login from a known device sends NOTHING.
 *   * The audit row is written either way, including the full technical metadata, and the
 *     `notification_sent` / `notification_reason` columns record what actually happened.
 *
 * WHY THE STUBS ARE INJECTED BEFORE REQUIRING THE SERVICE
 *   `loginSecurityNotificationService` pulls in the database, the WhatsApp sender, the geolocation
 *   lookup and the security-action service. Replacing those four at the module-cache level means
 *   the REAL service code runs — the branching under test is the production branching, not a copy.
 *
 * THE NOTIFICATION DECISION IS THE POINT
 *   A test that only checks "a message was produced" would pass even if the trusted-device rule
 *   were deleted. So the assertions are on `shouldNotify`/`status`, and the captured message list
 *   must stay EMPTY for the repeat login.
 */

const path = require("path");
const assert = require("assert");

const BACKEND = path.resolve(__dirname, "../nexshop-backend");

// ── state the stubs share ───────────────────────────────────────────────────
const tables = { login_events: [], security_action_tokens: [] };
const sent = [];              // captured WhatsApp sends
let nextLocation = { available: false };
let locationCalls = 0;

// ── database stub (models only the chains the service uses) ─────────────────
function makeQuery(table) {
  const state = { filters: [], mode: null, payload: null, orderDesc: false, limit: null };
  const api = {
    insert(rows) {
      state.mode = "insert";
      state.payload = Array.isArray(rows) ? rows : [rows];
      return api;
    },
    update(patch) { state.mode = "update"; state.payload = patch; return api; },
    select() { return api; },
    eq(col, val) { state.filters.push([col, val]); return api; },
    is(col, val) { state.filters.push([col, val]); return api; },
    in() { return api; },
    order(_col, opts) { state.orderDesc = opts?.ascending === false; return api; },
    limit(n) { state.limit = n; return api; },
    maybeSingle() { return Promise.resolve(api._run()); },
    single() { return Promise.resolve(api._run()); },
    then(resolve, reject) { return Promise.resolve(api._run()).then(resolve, reject); },
    _run() {
      const rows = tables[table] || (tables[table] = []);
      const matches = (row) => state.filters.every(([c, v]) => (row[c] ?? null) === v);
      if (state.mode === "insert") {
        const created = state.payload.map((row) => ({
          id: `evt-${tables.login_events.length + 1}`,
          created_at: new Date().toISOString(),
          notification_sent: false,
          notification_reason: null,
          ...row,
        }));
        rows.push(...created);
        return { data: created[0], error: null };
      }
      if (state.mode === "update") {
        const hit = rows.filter(matches);
        for (const row of hit) Object.assign(row, state.payload);
        return { data: hit[0] || null, error: null };
      }
      let hit = rows.filter(matches);
      if (state.orderDesc) {
        hit = hit.slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      }
      if (state.limit) hit = hit.slice(0, state.limit);
      return { data: hit, error: null };
    },
  };
  return api;
}

// ── inject every dependency BEFORE the service loads ───────────────────────
function stub(relative, exports) {
  const resolved = require.resolve(path.join(BACKEND, relative));
  require.cache[resolved] = {
    id: resolved, filename: resolved, loaded: true, exports, children: [], paths: [],
  };
}

stub("config/db.js", { from: (table) => makeQuery(table) });

stub("services/userWhatsAppService.js", {
  sendUserSecurityWhatsApp: async (phone, message) => {
    sent.push({ phone, message });
    return { success: true, reason: "stub" };
  },
});

stub("services/securityActionService.js", {
  DEFAULT_TTL_MINUTES: 15,
  buildSecurityActionUrl: (base, id) => `${base}/security/${id}`,
  createSecurityAction: async ({ userId }) => ({
    success: true, actionId: `Act${userId.slice(0, 8)}`, expiresAt: new Date(Date.now() + 900000).toISOString(),
  }),
  peekSecurityAction: async () => ({ status: "invalid" }),
  consumeSecurityAction: async () => ({ status: "invalid" }),
  hashActionId: (v) => `hash:${v}`,
});

// The real helpers module is kept, but its network lookup is replaced.
const helpersPath = require.resolve(path.join(BACKEND, "services/userNotificationHelpers.js"));
const realHelpers = require(helpersPath);
stub("services/userNotificationHelpers.js", {
  ...realHelpers,
  lookupIpLocation: async () => {
    locationCalls += 1;
    return nextLocation;
  },
});

const service = require(path.join(BACKEND, "services/loginSecurityNotificationService.js"));

let failures = 0;
function check(condition, message) {
  if (condition) console.log(`  PASS  ${message}`);
  else { failures += 1; console.log(`  FAIL  ${message}`); }
}

const UA_DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
                   "(KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36";
const UA_PHONE = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 " +
                 "(KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36";

function fakeReq(userAgent, ip = "182.9.2.44") {
  return {
    ip,
    get: (name) => (String(name).toLowerCase() === "user-agent" ? userAgent : undefined),
    headers: { "user-agent": userAgent },
    body: {},
  };
}

const ADMIN = { id: "admin-1", fullname: "Budi Admin", email: "budi@nexshop.cloud",
                phone: "628111111111", role: "admin" };
const STAFF = { id: "staff-1", fullname: "Sari Staff", email: "sari@nexshop.cloud",
                phone: "628222222222", role: "staff" };
const CUSTOMER = { id: "cust-1", fullname: "Rina Pembeli", email: "rina@gmail.com",
                   phone: "628333333333", role: "user" };

const JAKARTA = {
  available: true, source: "ipwho.is", city: "Jakarta", region: "DKI Jakarta",
  country: "Indonesia", countryCode: "ID", postal: "10110",
  latitude: -6.2088, longitude: 106.8456,
  mapUrl: "https://www.google.com/maps?q=-6.2088,106.8456",
  isp: "PT Telkom Indonesia", organization: "Telkomsel", asn: "AS7713",
  domain: "telkom.net.id", timezone: "Asia/Jakarta", timezoneUtc: "+07:00",
};
const BANDUNG = { ...JAKARTA, city: "Bandung", latitude: -6.9175, longitude: 107.6191 };

(async () => {
  console.log("=".repeat(74));
  console.log("NOTIFICATION RULES — ADMIN vs CUSTOMER, TRUSTED vs NEW DEVICE");
  console.log("=".repeat(74));

  // ── 1. ADMIN: notified every time ────────────────────────────────────────
  console.log("\n--- 1. ADMIN is notified on every login ---");
  nextLocation = JAKARTA;
  sent.length = 0;
  const admin1 = await service.sendLoginSecurityNotification(ADMIN, fakeReq(UA_DESKTOP));
  check(admin1.loginContext === "admin", `classified as admin (got ${admin1.loginContext})`);
  check(sent.length === 1, `one WhatsApp message sent (got ${sent.length})`);
  check(/Dashboard Admin NexShop/.test(sent[0]?.message || ""), "the message is the ADMIN template");
  check(!/Dashboard Staff/.test(sent[0]?.message || ""), "an admin does not get the staff wording");

  // a SECOND admin login from the SAME device must STILL notify
  const admin2 = await service.sendLoginSecurityNotification(ADMIN, fakeReq(UA_DESKTOP));
  check(sent.length === 2, `a repeat admin login still notifies (sent ${sent.length} total)`);
  check(admin2.loginContext === "admin", "the second admin login is still classified as admin");

  // ── 2. STAFF gets the staff wording ─────────────────────────────────────
  console.log("\n--- 2. STAFF uses the staff wording ---");
  sent.length = 0;
  const staff1 = await service.sendLoginSecurityNotification(STAFF, fakeReq(UA_DESKTOP));
  check(sent.length === 1, "staff login notifies");
  check(/Dashboard Staff NexShop/.test(sent[0]?.message || ""), "the message says 'Dashboard Staff'");
  check(staff1.loginContext === "admin", "staff is classified into the dashboard group");

  // ── 3. CUSTOMER: first-ever login (no history) notifies ─────────────────
  console.log("\n--- 3. CUSTOMER with no history is notified once ---");
  sent.length = 0;
  const cust1 = await service.sendLoginSecurityNotification(CUSTOMER, fakeReq(UA_DESKTOP));
  check(cust1.loginContext === "user", `classified as user (got ${cust1.loginContext})`);
  check(sent.length === 1, `first login notifies (sent ${sent.length})`);
  check(/Akun NexShop/.test(sent[0]?.message || ""), "the message is the CUSTOMER template");
  check(!/Dashboard Admin|Dashboard Staff/.test(sent[0]?.message || ""),
    "the customer message never shows admin/staff wording");

  // ── 4. CUSTOMER: SAME device again -> NO notification ───────────────────
  console.log("\n--- 4. CUSTOMER repeat login on a KNOWN device is silent ---");
  sent.length = 0;
  const cust2 = await service.sendLoginSecurityNotification(CUSTOMER, fakeReq(UA_DESKTOP));
  check(sent.length === 0, `no message sent for the trusted device (sent ${sent.length})`);
  check(cust2.status === "skipped" && cust2.reason === "trusted_device",
    `the result says why (${cust2.status}/${cust2.reason})`);

  // ── 5. CUSTOMER: NEW device -> notified ─────────────────────────────────
  console.log("\n--- 5. CUSTOMER on a NEW device IS notified ---");
  sent.length = 0;
  const cust3 = await service.sendLoginSecurityNotification(CUSTOMER, fakeReq(UA_PHONE));
  check(sent.length === 1, `a new device notifies (sent ${sent.length})`);
  check(cust3.isNewDevice === true, "the result flags isNewDevice");

  // ── 6. CUSTOMER: known device, NEW location -> notified ─────────────────
  console.log("\n--- 6. CUSTOMER from a NEW location IS notified ---");
  nextLocation = BANDUNG;
  sent.length = 0;
  const cust4 = await service.sendLoginSecurityNotification(CUSTOMER, fakeReq(UA_PHONE));
  check(sent.length === 1, `a new location notifies (sent ${sent.length})`);
  check(cust4.isNewLocation === true, "the result flags isNewLocation");

  // ── 7. the audit row is ALWAYS written, with full metadata ──────────────
  console.log("\n--- 7. the audit log keeps the FULL metadata, even when silent ---");
  const silentRow = tables.login_events.find((r) => r.user_id === CUSTOMER.id && !r.notification_sent
    && r.notification_reason === "trusted_device");
  check(Boolean(silentRow), "the silent (trusted-device) login still wrote a row");
  if (silentRow) {
    check(silentRow.ip === "182.9.2.44", "the row keeps the FULL ip");
    check(silentRow.ip_masked === "182.9.2.xxx", "the row keeps a masked copy");
    check(silentRow.isp === "PT Telkom Indonesia", "the row keeps the ISP");
    check(silentRow.asn === "AS7713", "the row keeps the ASN");
    check(silentRow.organization === "Telkomsel", "the row keeps the organisation");
    check(silentRow.latitude === -6.2088 && silentRow.longitude === 106.8456,
      "the row keeps the coordinates");
    check(silentRow.postal === "10110", "the row keeps the postcode");
    check(silentRow.timezone === "Asia/Jakarta", "the row keeps the timezone");
    check(silentRow.network_domain === "telkom.net.id", "the row keeps the network domain");
    check(String(silentRow.user_agent).includes("Mozilla/5.0"), "the row keeps the raw user-agent");
    check(silentRow.browser === "Google Chrome" && silentRow.os === "Windows",
      "the row keeps the parsed browser/os");
    check(Boolean(silentRow.device_fingerprint), "the row keeps the device fingerprint");
    check(silentRow.risk_level === "normal", "a trusted repeat is risk_level 'normal'");
  }

  const adminRow = tables.login_events.find((r) => r.user_id === ADMIN.id);
  check(Boolean(adminRow), "the admin login wrote a row");
  if (adminRow) {
    check(adminRow.login_context === "admin", "the admin row is marked login_context=admin");
    check(adminRow.risk_level === "elevated", "an admin login is risk_level 'elevated'");
    check(adminRow.notification_sent === true, "the admin row records notification_sent=true");
    check(adminRow.notification_reason === "admin_login", "the reason is recorded as admin_login");
  }

  const newDeviceRow = tables.login_events.find((r) => r.user_id === CUSTOMER.id
    && r.notification_reason === "new_device");
  check(Boolean(newDeviceRow), "the new-device login recorded reason 'new_device'");

  // ── 8. a customer with no phone number must not throw ───────────────────
  console.log("\n--- 8. guard rails ---");
  const noPhone = await service.sendLoginSecurityNotification(
    { ...CUSTOMER, id: "cust-nophone", phone: null, phone_normalized: null }, fakeReq(UA_PHONE));
  check(noPhone.success === false && noPhone.reason === "missing_user_phone",
    "a user without a phone number returns a named reason instead of throwing");
  const noUser = await service.sendLoginSecurityNotification(null, fakeReq(UA_PHONE));
  check(noUser.success === false && noUser.reason === "missing_user",
    "a missing user returns a named reason instead of throwing");

  // ── 9. geolocation failure must not break the login ─────────────────────
  console.log("\n--- 9. geolocation failure is survivable ---");
  nextLocation = { available: false };
  sent.length = 0;
  const noGeo = await service.sendLoginSecurityNotification(
    { ...CUSTOMER, id: "cust-nogeo" }, fakeReq(UA_PHONE));
  check(sent.length === 1, "the notification is still sent when geolocation fails");
  check(/Tidak terdeteksi/.test(sent[0]?.message || ""),
    "the location line degrades to 'Tidak terdeteksi'");
  check(noGeo.loginContext === "user", "the classification still works without geolocation");

  console.log("\n" + "=".repeat(74));
  if (failures) {
    console.log(`RESULT: ${failures} FAILURE(S)`);
    process.exit(1);
  }
  console.log(`RESULT: PASS — ${tables.login_events.length} audit rows, rules verified`);
})();
