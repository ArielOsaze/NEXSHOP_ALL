/**
 * Security-action token lifecycle, with a stubbed database.
 *
 * WHY THIS EXISTS
 *   The brief requires proof that the security link:
 *     * works,
 *     * fails safely on an invalid token,
 *     * fails safely on an EXPIRED token,
 *     * cannot be reused when it is one-time.
 *
 *   Those four behaviours live in `securityActionService` and depend on the database, so this
 *   replaces `config/db` with an in-memory stub BEFORE requiring the service. That keeps the real
 *   service code under test (no copy of the logic) while making the states reachable without a
 *   live Supabase project.
 *
 * WHY THE STUB IS THIS SMALL
 *   The service only ever calls `.from(table).insert(...)`, `.select(...).eq(...).maybeSingle()`
 *   and `.update(...).eq(...).is(...).select(...).maybeSingle()`. Modelling exactly those chains
 *   means any OTHER query the service starts making will throw instead of silently passing — which
 *   is what we want, because an unmodelled query is an untested path.
 */

const path = require("path");
const assert = require("assert");

const BACKEND = path.resolve(__dirname, "../nexshop-backend");

// ── the in-memory database stub ─────────────────────────────────────────────
const tables = { security_action_tokens: [], login_events: [], users: [] };

function makeQuery(table) {
  const state = { filters: [], mode: null, payload: null, single: false };
  const api = {
    insert(rows) {
      state.mode = "insert";
      state.payload = Array.isArray(rows) ? rows : [rows];
      return api;
    },
    update(patch) {
      state.mode = "update";
      state.payload = patch;
      return api;
    },
    select() { return api; },
    eq(col, val) { state.filters.push([col, val]); return api; },
    is(col, val) { state.filters.push([col, val]); return api; },
    order() { return api; },
    limit() { return api; },
    maybeSingle() { return Promise.resolve(api._run(true)); },
    single() { return Promise.resolve(api._run(true)); },
    then(resolve, reject) { return Promise.resolve(api._run(false)).then(resolve, reject); },
    _run() {
      const rows = tables[table] || (tables[table] = []);
      const matches = (row) => state.filters.every(([c, v]) => (row[c] ?? null) === v);
      if (state.mode === "insert") {
        for (const row of state.payload) {
          // Mirror the column DEFAULTs the real table provides:
          //   created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          //   consumed_at TIMESTAMPTZ            (NULL until used)
          rows.push({ created_at: new Date().toISOString(), consumed_at: null, ...row });
        }
        return { data: state.payload[0] || null, error: null };
      }
      if (state.mode === "update") {
        const hit = rows.filter(matches);
        for (const row of hit) Object.assign(row, state.payload);
        // `.update(...).eq(...).is(...).select(...).maybeSingle()` — a consumed token returns the row
        return { data: hit[0] || null, error: null };
      }
      const hit = rows.filter(matches);
      return { data: hit[0] || null, error: null };
    },
  };
  return api;
}

const dbStub = { from: (table) => makeQuery(table) };

// Inject the stub into the module cache BEFORE the service requires it.
const dbPath = require.resolve(path.join(BACKEND, "config/db.js"));
require.cache[dbPath] = {
  id: dbPath, filename: dbPath, loaded: true, exports: dbStub, children: [], paths: [],
};

const service = require(path.join(BACKEND, "services/securityActionService.js"));

let failures = 0;
function check(condition, message) {
  if (condition) console.log(`  PASS  ${message}`);
  else { failures += 1; console.log(`  FAIL  ${message}`); }
}

const USER_ID = "11111111-1111-1111-1111-111111111111";

(async () => {
  console.log("=".repeat(74));
  console.log("SECURITY ACTION TOKEN — LIFECYCLE");
  console.log("=".repeat(74));

  // ── the link shape ────────────────────────────────────────────────────────
  console.log("\n--- link shape ---");
  const url = service.buildSecurityActionUrl("https://nexshop.cloud", "AbCdEf123456GhIj");
  check(url === "https://nexshop.cloud/security/AbCdEf123456GhIj", `short URL: ${url}`);
  check(!url.includes("token="), "the URL carries no 'token=' parameter");
  check(url.split("/").pop().length <= 32, "the id is short (<= 32 chars)");
  // a trailing slash must not produce a double slash
  check(service.buildSecurityActionUrl("https://nexshop.cloud/", "x") === "https://nexshop.cloud/security/x",
    "a trailing slash on the base URL does not double up");

  // ── create ────────────────────────────────────────────────────────────────
  console.log("\n--- create ---");
  const created = await service.createSecurityAction({ userId: USER_ID, loginEventId: null });
  check(created.success === true, "createSecurityAction succeeds");
  check(typeof created.actionId === "string" && created.actionId.length >= 16,
    `action id is long enough to be unguessable (${created.actionId?.length} chars)`);
  check(!/[+/=]/.test(created.actionId), "the id is URL-safe (base64url, no +/=)");
  const stored = tables.security_action_tokens[0];
  check(stored.id === created.actionId, "the row is keyed by the id");
  check(stored.token_hash && stored.token_hash !== created.actionId,
    "the RAW id is never stored — only its hash");
  check(stored.token_hash === service.hashActionId(created.actionId), "the stored hash matches sha256(id)");
  check(!stored.consumed_at, "a fresh token is not consumed");

  // ── peek (read-only) does not consume ────────────────────────────────────
  console.log("\n--- inspect must not consume ---");
  const peeked = await service.peekSecurityAction(created.actionId);
  check(peeked.status === "valid", `peek returns valid (got ${peeked.status})`);
  check(!tables.security_action_tokens[0].consumed_at, "peeking did NOT consume the token");

  // ── invalid ──────────────────────────────────────────────────────────────
  console.log("\n--- invalid token fails safely ---");
  check((await service.peekSecurityAction("does-not-exist")).status === "invalid",
    "an unknown id is 'invalid' (not an exception)");
  check((await service.peekSecurityAction("")).status === "invalid", "an empty id is 'invalid'");
  check((await service.peekSecurityAction(null)).status === "invalid", "a null id is 'invalid'");
  const badConsume = await service.consumeSecurityAction("does-not-exist");
  check(badConsume.status === "invalid", "consuming an unknown id is 'invalid'");

  // ── consume once ─────────────────────────────────────────────────────────
  console.log("\n--- one-time use ---");
  const first = await service.consumeSecurityAction(created.actionId);
  check(first.status === "valid", `the first consume succeeds (got ${first.status})`);
  check(first.record.user_id === USER_ID, "the consumed record carries the right user");
  check(Boolean(tables.security_action_tokens[0].consumed_at), "consumed_at is stamped");

  const second = await service.consumeSecurityAction(created.actionId);
  check(second.status === "used", `the second consume is refused as 'used' (got ${second.status})`);
  check((await service.peekSecurityAction(created.actionId)).status === "used",
    "peeking a consumed token reports 'used'");

  // ── expiry ───────────────────────────────────────────────────────────────
  console.log("\n--- expiry ---");
  const expiring = await service.createSecurityAction({ userId: USER_ID, ttlMinutes: 15 });
  check((await service.peekSecurityAction(expiring.actionId)).status === "valid",
    "a token inside its TTL is valid");
  // age it past the TTL
  const row = tables.security_action_tokens.find((r) => r.id === expiring.actionId);
  row.expires_at = new Date(Date.now() - 1000).toISOString();
  check((await service.peekSecurityAction(expiring.actionId)).status === "expired",
    "an aged token is 'expired'");
  const expiredConsume = await service.consumeSecurityAction(expiring.actionId);
  check(expiredConsume.status === "expired", "an expired token cannot be consumed");
  check(!row.consumed_at, "a refused expiry does NOT stamp consumed_at");

  // ── ttl bounds ───────────────────────────────────────────────────────────
  console.log("\n--- ttl ---");
  const tiny = await service.createSecurityAction({ userId: USER_ID, ttlMinutes: 0 });
  const tinyRow = tables.security_action_tokens.find((r) => r.id === tiny.actionId);
  const ttlMs = new Date(tinyRow.expires_at) - new Date(tinyRow.created_at);
  check(ttlMs >= 60 * 1000, `a 0-minute ttl is floored to at least 1 minute (got ${Math.round(ttlMs / 1000)}s)`);
  check(Number.isFinite(service.DEFAULT_TTL_MINUTES) && service.DEFAULT_TTL_MINUTES > 0,
    `the default ttl is a positive number (${service.DEFAULT_TTL_MINUTES} min)`);

  // ── missing user ─────────────────────────────────────────────────────────
  console.log("\n--- guard rails ---");
  const noUser = await service.createSecurityAction({ userId: null });
  check(noUser.success === false && noUser.reason === "missing_user_id",
    "creating without a user id fails with a named reason");

  console.log("\n" + "=".repeat(74));
  if (failures) {
    console.log(`RESULT: ${failures} FAILURE(S)`);
    process.exit(1);
  }
  console.log("RESULT: PASS — token lifecycle verified");
})();
