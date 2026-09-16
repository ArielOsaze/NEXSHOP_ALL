#!/usr/bin/env node
/**
 * Verify the /security/<id> flow against the LIVE API, using a REAL token.
 *
 * WHY THIS EXISTS
 *   The page and the API are separate files that must agree on field names. Reading both and
 *   comparing by eye is how mismatches slip through, so this creates a real token through the real
 *   service, then calls the real HTTP endpoint and asserts every field the page READS is present in
 *   the response the API WRITES.
 *
 * WHAT IT DOES NOT DO
 *   It does not consume the token through the browser, and it does not send WhatsApp. The token is
 *   created directly in the database and deleted at the end; the deletion is verified.
 */

const fs = require("fs");
const path = require("path");

const BACKEND = path.join(__dirname, "..", "nexshop-backend");
require(path.join(BACKEND, "node_modules", "dotenv")).config({ path: path.join(BACKEND, ".env") });

const { createClient } = require(path.join(BACKEND, "node_modules", "@supabase/supabase-js"));
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
const actions = require(path.join(BACKEND, "services", "securityActionService.js"));

const API = process.env.API_BASE || "https://nexshop.cloud/api";

let passed = 0;
let failed = 0;
const failures = [];

function check(label, ok, detail = "") {
    if (ok) { passed++; console.log(`  PASS  ${label}`); }
    else { failed++; failures.push(label + (detail ? ` — ${detail}` : "")); console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`); }
}

async function get(url) {
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    let body = null;
    try { body = await res.json(); } catch { /* non-JSON */ }
    return { status: res.status, body };
}

async function main() {
    console.log("=".repeat(78));
    console.log("LIVE /security/<id> CONTRACT CHECK");
    console.log("=".repeat(78));

    const { data: users } = await db.from("users").select("id, fullname, email, role").limit(1);
    const user = users && users[0];
    if (!user) { console.log("no user rows to test with"); process.exit(1); }
    console.log(`  using real user id ${user.id} (role ${user.role}) — referenced only`);

    // a real token, exactly as the notification service would create one
    const created = await actions.createSecurityAction({ userId: user.id, purpose: "secure_account", ttlMinutes: 15 });
    check("createSecurityAction succeeded", created.success === true, JSON.stringify(created).slice(0, 160));
    if (!created.success) process.exit(1);
    const actionId = created.actionId;
    console.log(`  created token id: ${actionId.slice(0, 6)}… (${actionId.length} chars)`);

    // ── the fields the PAGE reads, straight out of the frontend source ─────────────────
    const pageSrc = fs.readFileSync(
        path.join(BACKEND, "..", "nexshop-frontend", "security-action.js"), "utf8");
    const pageReads = {
        inspectMessage: /result\.data\.message/.test(pageSrc),
        inspectContext: /result\.data\.context/.test(pageSrc),
        inspectStaff: /result\.data\.user\?\.isStaffAccount/.test(pageSrc),
        consumeMessage: /consumed\.data\.message/.test(pageSrc),
        consumeResetUrl: /consumed\.data\.resetUrl/.test(pageSrc),
    };
    console.log("\n1. what the page READS (from its source)");
    for (const [k, v] of Object.entries(pageReads)) check(`page reads ${k}`, v);

    // ── the inspect endpoint ───────────────────────────────────────────────────────────
    console.log("\n2. GET /security-action/<valid id>");
    const inspect = await get(`${API}/auth/security-action/${encodeURIComponent(actionId)}`);
    check("HTTP 200", inspect.status === 200, String(inspect.status));
    check("body.valid === true", inspect.body?.valid === true, JSON.stringify(inspect.body).slice(0, 200));
    // The page reads `message` ONLY inside its `if (!result.ok)` branch, so a 200 has no reason to
    // carry one. Asserting it here was a bug in this test: it demanded a field the contract does
    // not require on success. What matters is that the page never reads an undefined on the path
    // it actually takes, and that FAILURE responses always carry a displayable message.
    check("the page reads message only on failure (guard against a contract change)",
        /if \(!result\.ok\)[\s\S]{0,200}result\.data\.message/.test(pageSrc),
        "the page no longer reads message on the failure path");
    check("body.context exists (page reads it on success)", inspect.body?.context !== undefined,
        `context is ${typeof inspect.body?.context}`);
    check("body.user.isStaffAccount exists (page reads it)", typeof inspect.body?.user?.isStaffAccount === "boolean",
        JSON.stringify(inspect.body?.user));
    check("body.purpose present", Boolean(inspect.body?.purpose), String(inspect.body?.purpose));
    check("body.expiresAt present", Boolean(inspect.body?.expiresAt), String(inspect.body?.expiresAt));

    // ── what the page must NOT be able to see ──────────────────────────────────────────
    console.log("\n3. the endpoint must not leak");
    const raw = JSON.stringify(inspect.body);
    check("no raw token hash", !raw.includes("token_hash") && !/"[0-9a-f]{64}"/.test(raw), "a 64-hex hash is present");
    check("no full email", !raw.includes(user.email) || raw.includes("***"),
        "the full email address is exposed");
    check("no full user id", !raw.includes(`"${user.id}"`) || typeof inspect.body?.user?.id === "undefined",
        "user.id is exposed");

    // ── the consume endpoint (this is the one that mints the reset token) ──────────────
    console.log("\n4. POST /security-action/<id>/consume");
    const consumeRes = await fetch(`${API}/auth/security-action/${encodeURIComponent(actionId)}/consume`, {
        method: "POST", headers: { Accept: "application/json" },
    });
    const consumeBody = await consumeRes.json().catch(() => null);
    check("HTTP 200", consumeRes.status === 200, String(consumeRes.status));
    check("body.success === true", consumeBody?.success === true, JSON.stringify(consumeBody).slice(0, 200));
    check("body.message exists (page reads it)", typeof consumeBody?.message === "string", String(consumeBody?.message));
    check("body.resetUrl exists (page redirects to it)", typeof consumeBody?.resetUrl === "string" && consumeBody.resetUrl.length > 0,
        String(consumeBody?.resetUrl).slice(0, 80));
    check("resetUrl points at the frontend, not the API", /nexshop\.cloud/.test(consumeBody?.resetUrl || ""),
        String(consumeBody?.resetUrl).slice(0, 80));

    // ── single use, over real HTTP ─────────────────────────────────────────────────────
    console.log("\n5. single use over HTTP");
    const again = await fetch(`${API}/auth/security-action/${encodeURIComponent(actionId)}/consume`, {
        method: "POST", headers: { Accept: "application/json" },
    });
    const againBody = await again.json().catch(() => null);
    check("the second consume is refused", again.status === 410, String(again.status));
    check("with ACTION_USED", againBody?.code === "ACTION_USED", JSON.stringify(againBody).slice(0, 120));

    // ── an invalid id ──────────────────────────────────────────────────────────────────
    console.log("\n6. an invalid id");
    const bad = await get(`${API}/auth/security-action/AbCdEf123456GhIj`);
    check("HTTP 404", bad.status === 404, String(bad.status));
    check("with ACTION_NOT_FOUND", bad.body?.code === "ACTION_NOT_FOUND", JSON.stringify(bad.body).slice(0, 120));
    check("and a message the page can display", typeof bad.body?.message === "string" && bad.body.message.length > 0,
        String(bad.body?.message));
    check("the failure body has the shape the page expects (valid/code/message)",
        bad.body?.valid === false && typeof bad.body?.code === "string" && typeof bad.body?.message === "string",
        JSON.stringify(bad.body));

    // ── cleanup ────────────────────────────────────────────────────────────────────────
    console.log("\n7. cleanup");
    await db.from("security_action_tokens").delete().eq("id", actionId);
    const { data: left } = await db.from("security_action_tokens").select("id").eq("id", actionId);
    check("the test token is gone", (left || []).length === 0, `${(left || []).length} left`);

    console.log("\n" + "=".repeat(78));
    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    if (failed) { console.log("\nFAILURES:"); failures.forEach((f) => console.log("  - " + f)); }
    console.log("=".repeat(78));
    process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error("UNCAUGHT", e && e.stack ? e.stack : e); process.exit(1); });
