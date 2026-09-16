/**
 * The Login Activity endpoints must fail in a way an operator can act on.
 *
 * WHY THIS EXISTS
 *   `migrations/030_create_login_events.sql` is applied BY HAND (the repo has no migration runner —
 *   see AGENTS.md), so there is a real window where the code is deployed and the table is not. In
 *   that window the endpoints must NOT answer a generic 500: the operator would read that as "the
 *   server is broken" and go looking in the wrong place.
 *
 *   The repo already has a pattern for this (reseller, webhook relay, ratings): answer 503 with a
 *   machine-readable code and a message that names the migration. This asserts the Login Activity
 *   endpoints follow it.
 *
 * HOW THE MISSING TABLE IS SIMULATED
 *   `config/db` is replaced with a client whose queries return the exact error shapes Postgres and
 *   PostgREST produce (`42P01` and `PGRST205`), plus a couple of unrelated errors that must still be
 *   500 — because a "503 for everything" implementation would hide genuine breakage.
 */

const path = require("path");
const assert = require("assert");

const BACKEND = path.resolve(__dirname, "../nexshop-backend");

let nextError = null;

function makeQuery() {
  const api = {
    select() { return api; },
    eq() { return api; },
    in() { return api; },
    order() { return api; },
    limit() { return api; },
    maybeSingle() { return Promise.resolve({ data: null, error: nextError }); },
    single() { return Promise.resolve({ data: null, error: nextError }); },
    then(resolve, reject) {
      return Promise.resolve({ data: nextError ? null : [], error: nextError }).then(resolve, reject);
    },
  };
  return api;
}

const dbPath = require.resolve(path.join(BACKEND, "config/db.js"));
require.cache[dbPath] = {
  id: dbPath, filename: dbPath, loaded: true,
  exports: { from: () => makeQuery() }, children: [], paths: [],
};

const controller = require(path.join(BACKEND, "controllers/authController.js"));

let failures = 0;
function check(condition, message) {
  if (condition) console.log(`  PASS  ${message}`);
  else { failures += 1; console.log(`  FAIL  ${message}`); }
}

/** Minimal express response double that records what the controller answered. */
function fakeRes() {
  const res = {
    statusCode: 200, payload: null,
    status(code) { res.statusCode = code; return res; },
    json(body) { res.payload = body; return res; },
  };
  return res;
}

(async () => {
  console.log("=".repeat(74));
  console.log("LOGIN ACTIVITY — UN-APPLIED MIGRATION HANDLING");
  console.log("=".repeat(74));

  const reqAdmin = { user: { id: "admin-1", role: "admin" }, query: {} };
  const reqUser = { user: { id: "user-1", role: "user" }, query: {} };

  // ── Postgres undefined_table ─────────────────────────────────────────────
  console.log("\n--- Postgres 42P01 (undefined_table) ---");
  nextError = { code: "42P01", message: 'relation "public.login_events" does not exist' };
  let res = fakeRes();
  await controller.getAdminLoginActivity(reqAdmin, res);
  check(res.statusCode === 503, `admin endpoint answers 503 (got ${res.statusCode})`);
  check(res.payload?.code === "LOGIN_ACTIVITY_NOT_SETUP", `code is LOGIN_ACTIVITY_NOT_SETUP (got ${res.payload?.code})`);
  check(/030_create_login_events\.sql/.test(res.payload?.message || ""),
    "the message names the migration to run");

  res = fakeRes();
  await controller.getOwnLoginActivity(reqUser, res);
  check(res.statusCode === 503, `customer endpoint answers 503 (got ${res.statusCode})`);
  check(res.payload?.code === "LOGIN_ACTIVITY_NOT_SETUP", "customer endpoint uses the same code");

  // ── PostgREST schema-cache miss ─────────────────────────────────────────
  console.log("\n--- PostgREST PGRST205 (table not in schema cache) ---");
  nextError = { code: "PGRST205", message: "Could not find the table 'public.login_events' in the schema cache" };
  res = fakeRes();
  await controller.getAdminLoginActivity(reqAdmin, res);
  check(res.statusCode === 503, `still 503 (got ${res.statusCode})`);

  // ── an error message that only mentions the table ───────────────────────
  console.log("\n--- a bare 'does not exist' message with no code ---");
  nextError = { message: 'relation "login_events" does not exist' };
  res = fakeRes();
  await controller.getAdminLoginActivity(reqAdmin, res);
  check(res.statusCode === 503, `still detected as a missing table (got ${res.statusCode})`);

  // ── a REAL failure must stay 500 ────────────────────────────────────────
  console.log("\n--- unrelated failures must NOT be reported as 'not set up' ---");
  nextError = { code: "57014", message: "canceling statement due to statement timeout" };
  res = fakeRes();
  await controller.getAdminLoginActivity(reqAdmin, res);
  check(res.statusCode === 500, `a timeout is a 500, not a 503 (got ${res.statusCode})`);
  check(!res.payload?.code, "a real failure carries no NOT_SETUP code");

  nextError = { code: "42501", message: "permission denied for table login_events" };
  res = fakeRes();
  await controller.getAdminLoginActivity(reqAdmin, res);
  check(res.statusCode === 500, `a permission error is a 500 (got ${res.statusCode})`);

  // ── the happy path still works ──────────────────────────────────────────
  console.log("\n--- happy path ---");
  nextError = null;
  res = fakeRes();
  await controller.getAdminLoginActivity(reqAdmin, res);
  check(res.statusCode === 200, `200 when the table exists (got ${res.statusCode})`);
  check(Array.isArray(res.payload?.events), "the response carries an events array");
  check(typeof res.payload?.summary === "object", "the response carries a summary object");

  res = fakeRes();
  await controller.getOwnLoginActivity(reqUser, res);
  check(res.statusCode === 200, `customer endpoint 200 (got ${res.statusCode})`);
  check(Array.isArray(res.payload?.events), "customer response carries an events array");

  // ── the customer view must never expose the audit-only fields ───────────
  console.log("\n--- the customer view stays simple ---");
  const simple = res.payload?.events?.[0];
  const source = require("fs").readFileSync(path.join(BACKEND, "controllers/authController.js"), "utf8");
  const simpleSelect = source.match(/LOGIN_ACTIVITY_SELECT_SIMPLE = "([^"]+)"/)?.[1] || "";
  for (const field of ["ip", "user_agent", "isp", "asn", "latitude", "longitude", "network_domain"]) {
    check(!new RegExp(`\\b${field}\\b`).test(simpleSelect),
      `the customer SELECT omits '${field}'`);
  }
  check(/created_at/.test(simpleSelect) && /browser/.test(simpleSelect) && /city/.test(simpleSelect),
    "the customer SELECT keeps time, device and location");
  void simple;

  console.log("\n" + "=".repeat(74));
  if (failures) {
    console.log(`RESULT: ${failures} FAILURE(S)`);
    process.exit(1);
  }
  console.log("RESULT: PASS — migration handling verified");
})();
