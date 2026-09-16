/**
 * The /security/<id> endpoints over HTTP, including the failure codes.
 *
 * WHY THIS EXISTS
 *   `qa_security_action_token.js` tests the SERVICE (does the token expire, can it be reused).
 *   This tests the HTTP surface the browser actually calls, because the two can disagree: a service
 *   that correctly reports `expired` still produces a wrong user experience if the controller maps
 *   it to 500 instead of 410, or if it leaks the raw token in the response.
 *
 *   It also asserts the response NEVER contains the raw action id or any audit-only field — the
 *   page is reachable by anyone holding the link, so it must only show what the recipient needs.
 *
 * NO SERVER IS STARTED
 *   The controller is invoked directly with an express-like request/response double. That keeps the
 *   test fast and dependency-free while still exercising the real status-code mapping and the real
 *   response shape.
 */

const path = require("path");
const assert = require("assert");

const BACKEND = path.resolve(__dirname, "../nexshop-backend");

// ── the stubbed service + db ────────────────────────────────────────────────
const serviceState = { peek: { status: "invalid" }, consume: { status: "invalid" } };
const eventRow = {
  created_at: "2026-09-16T03:30:00.000Z",
  browser: "Google Chrome",
  os: "Windows",
  device_type: "Desktop",
  city: "Jakarta",
  country: "Indonesia",
  ip_masked: "182.9.2.xxx",
  login_context: "user",
  role: "user",
  status: "success",
  auth_method: "password",
  // audit-only fields that must NOT reach the browser:
  ip: "182.9.2.44",
  user_agent: "Mozilla/5.0 (Windows NT 10.0) Chrome/128",
  isp: "PT Telkom Indonesia",
  asn: "AS7713",
  latitude: -6.2088,
  longitude: 106.8456,
};
const userRow = { fullname: "Rina Pembeli", email: "rina@gmail.com", role: "user" };

function stub(relative, exports) {
  const resolved = require.resolve(path.join(BACKEND, relative));
  require.cache[resolved] = {
    id: resolved, filename: resolved, loaded: true, exports, children: [], paths: [],
  };
}

function makeQuery(table) {
  const api = {
    select() { return api; },
    eq() { return api; },
    update() { return api; },
    is() { return api; },
    maybeSingle() {
      if (table === "login_events") return Promise.resolve({ data: eventRow, error: null });
      if (table === "users") return Promise.resolve({ data: userRow, error: null });
      return Promise.resolve({ data: null, error: null });
    },
    then(resolve) { return Promise.resolve({ data: null, error: null }).then(resolve); },
  };
  return api;
}
stub("config/db.js", { from: (table) => makeQuery(table) });
stub("services/securityActionService.js", {
  peekSecurityAction: async () => serviceState.peek,
  consumeSecurityAction: async () => serviceState.consume,
  createSecurityAction: async () => ({ success: true, actionId: "x" }),
  buildSecurityActionUrl: (b, id) => `${b}/security/${id}`,
  hashActionId: (v) => `h:${v}`,
  DEFAULT_TTL_MINUTES: 15,
});

const controller = require(path.join(BACKEND, "controllers/securityActionController.js"));

let failures = 0;
function check(condition, message) {
  if (condition) console.log(`  PASS  ${message}`);
  else { failures += 1; console.log(`  FAIL  ${message}`); }
}

function fakeRes() {
  const res = {
    statusCode: 200, payload: null,
    status(c) { res.statusCode = c; return res; },
    json(b) { res.payload = b; return res; },
  };
  return res;
}
const reqWith = (id) => ({ params: { id } });

(async () => {
  console.log("=".repeat(74));
  console.log("SECURITY ACTION — HTTP SURFACE");
  console.log("=".repeat(74));

  const RAW_ID = "AbCdEf123456GhIj";

  // ── invalid ──────────────────────────────────────────────────────────────
  console.log("\n--- invalid id ---");
  serviceState.peek = { status: "invalid" };
  let res = fakeRes();
  await controller.inspectSecurityAction(reqWith(RAW_ID), res);
  check(res.statusCode === 404, `404 for an unknown id (got ${res.statusCode})`);
  check(res.payload?.valid === false, "the body says valid:false");
  check(res.payload?.code === "ACTION_NOT_FOUND", `named code (got ${res.payload?.code})`);
  check(typeof res.payload?.message === "string" && res.payload.message.length > 0,
    "a human-readable message is present");

  // ── expired ──────────────────────────────────────────────────────────────
  console.log("\n--- expired id ---");
  serviceState.peek = { status: "expired", expiresAt: "2026-09-16T03:00:00.000Z" };
  res = fakeRes();
  await controller.inspectSecurityAction(reqWith(RAW_ID), res);
  check(res.statusCode === 410, `410 Gone for an expired id (got ${res.statusCode})`);
  check(res.payload?.code === "ACTION_EXPIRED", `named code (got ${res.payload?.code})`);
  check(/kedaluwarsa|expired/i.test(res.payload?.message || ""), "the message explains the expiry");

  // ── already used ─────────────────────────────────────────────────────────
  console.log("\n--- already-used id ---");
  serviceState.peek = { status: "used" };
  res = fakeRes();
  await controller.inspectSecurityAction(reqWith(RAW_ID), res);
  check(res.statusCode === 410, `410 for a used id (got ${res.statusCode})`);
  check(res.payload?.code === "ACTION_USED", `named code (got ${res.payload?.code})`);

  // ── valid: shape + no leakage ────────────────────────────────────────────
  console.log("\n--- valid id: what the page receives ---");
  serviceState.peek = {
    status: "valid",
    record: { user_id: "user-1", login_event_id: "evt-1", purpose: "secure_account",
              expires_at: "2026-09-16T03:45:00.000Z" },
  };
  res = fakeRes();
  await controller.inspectSecurityAction(reqWith(RAW_ID), res);
  check(res.statusCode === 200, `200 for a valid id (got ${res.statusCode})`);
  check(res.payload?.valid === true, "the body says valid:true");
  check(res.payload?.context?.device === "Google Chrome — Windows", "the context carries the device");
  check(res.payload?.context?.location === "Jakarta, Indonesia", "the context carries the location");
  check(res.payload?.user?.emailMasked === "ri*********@gmail.com" || /\*+@/.test(res.payload?.user?.emailMasked || ""),
    `the email is MASKED (got ${res.payload?.user?.emailMasked})`);

  const body = JSON.stringify(res.payload);
  for (const [label, needle] of [
    ["the raw action id", RAW_ID],
    ["the raw ip", "182.9.2.44"],
    ["the raw user-agent", "Mozilla/5.0"],
    ["the ISP", "PT Telkom Indonesia"],
    ["the ASN", "AS7713"],
    ["the latitude", "-6.2088"],
    ["the longitude", "106.8456"],
  ]) {
    check(!body.includes(needle), `the response never contains ${label}`);
  }
  check(body.includes("182.9.2.xxx"), "the masked ip IS included (it is safe to show)");

  // ── over-long id is rejected before touching the database ───────────────
  console.log("\n--- guard rails ---");
  res = fakeRes();
  await controller.inspectSecurityAction(reqWith("x".repeat(200)), res);
  check(res.statusCode === 400, `an over-long id is rejected with 400 (got ${res.statusCode})`);
  check(res.payload?.code === "INVALID_ACTION", `named code (got ${res.payload?.code})`);

  res = fakeRes();
  await controller.inspectSecurityAction(reqWith(""), res);
  check(res.statusCode === 400, `an empty id is rejected with 400 (got ${res.statusCode})`);

  // ── consume ──────────────────────────────────────────────────────────────
  console.log("\n--- consume ---");
  serviceState.consume = { status: "invalid" };
  res = fakeRes();
  await controller.consumeSecurityAction(reqWith(RAW_ID), res);
  check(res.statusCode === 404, `consuming an unknown id is 404 (got ${res.statusCode})`);

  serviceState.consume = { status: "expired" };
  res = fakeRes();
  await controller.consumeSecurityAction(reqWith(RAW_ID), res);
  check(res.statusCode === 410, `consuming an expired id is 410 (got ${res.statusCode})`);
  check(res.payload?.code === "ACTION_EXPIRED", "named code for the expired consume");

  serviceState.consume = { status: "used" };
  res = fakeRes();
  await controller.consumeSecurityAction(reqWith(RAW_ID), res);
  check(res.statusCode === 410, `consuming twice is 410 (got ${res.statusCode})`);
  check(res.payload?.code === "ACTION_USED", "named code for the reuse attempt");

  serviceState.consume = { status: "valid", record: { user_id: "user-1", login_event_id: "evt-1",
                                                       purpose: "secure_account" } };
  res = fakeRes();
  await controller.consumeSecurityAction(reqWith(RAW_ID), res);
  check(res.statusCode === 200, `a valid consume succeeds (got ${res.statusCode})`);
  check(res.payload?.success === true, "the body says success:true");
  check(typeof res.payload?.resetUrl === "string" && res.payload.resetUrl.includes("reset"),
    "it returns a reset URL for the NEXT step only");
  check(res.payload?.resetExpiresAt, "it states when that reset link expires");

  console.log("\n" + "=".repeat(74));
  if (failures) {
    console.log(`RESULT: ${failures} FAILURE(S)`);
    process.exit(1);
  }
  console.log("RESULT: PASS — HTTP surface verified");
})();
