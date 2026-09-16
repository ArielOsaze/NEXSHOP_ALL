/**
 * END-TO-END against the REAL Supabase database, with WhatsApp stubbed out.
 *
 * WHY THIS EXISTS
 *   Every other test in this refactor uses a stubbed database, which proves the LOGIC but not that
 *   the SQL actually works. This one runs on the VPS against the live `login_events` and
 *   `security_action_tokens` tables, so a column that does not exist, a NOT NULL that is not
 *   satisfied, or a foreign key that rejects the row will surface here.
 *
 * WHAT IS DELIBERATELY STUBBED
 *   The WhatsApp sender. This must never send a real message: the phone number below is not a real
 *   user, but a bug in the stub could still reach the gateway. `sendUserSecurityWhatsApp` is
 *   replaced BEFORE the service is required, and the captured text is what gets asserted.
 *
 * WHAT IS NOT STUBBED
 *   Supabase. Rows are written and then DELETED in the cleanup step, and the cleanup is asserted —
 *   a test that leaves rows behind in a production table is worse than no test.
 */

"use strict";

const fs = require("fs");
const path = require("path");

// Resolve the backend directory from the SCRIPT'S OWN location, so this file runs both from the
// repo (`regtest/…` with the backend at `../nexshop-backend`) and from a copy dropped INSIDE the
// backend (where the backend is `.`). Hardcoding `..` broke the second case on the VPS.
function findBackend(start) {
    const candidates = [
        path.join(start, "..", "nexshop-backend"),
        start,
        path.join(start, ".."),
    ];
    for (const dir of candidates) {
        if (fs.existsSync(path.join(dir, "services", "userNotificationHelpers.js"))) return dir;
    }
    throw new Error("cannot locate the backend from " + start);
}

const BACKEND = findBackend(__dirname);

// .env lives in the backend; load it before anything reads process.env.
require(path.join(BACKEND, "node_modules", "dotenv")).config({ path: path.join(BACKEND, ".env") });
const helpers = require(path.join(BACKEND, "services/userNotificationHelpers.js"));

// ── stub the WhatsApp transport BEFORE the service loads it ─────────────────────────────
//
// MEASURED MISTAKE: the first version of this file stubbed `sendUserSecurityWhatsApp` on
// `userNotificationHelpers`, which does NOT export it. The real sender lives in
// `userWhatsAppService`, so the stub silently did nothing and the test was calling the REAL
// WhatsApp transport. It only failed to send because the fake phone number was rejected as
// invalid — a valid number would have messaged a stranger. The stub must target the module the
// service actually imports.
const sent = [];
const senderPath = require.resolve(path.join(BACKEND, "services/userWhatsAppService.js"));
const senderModule = require(senderPath);
const originalSend = senderModule.sendUserSecurityWhatsApp;

senderModule.sendUserSecurityWhatsApp = async (phone, message) => {
    sent.push({ phone, message });
    return { success: true, provider: "stub" };
};

const service = require(path.join(BACKEND, "services/loginSecurityNotificationService.js"));
const actions = require(path.join(BACKEND, "services/securityActionService.js"));
const { createClient } = require("@supabase/supabase-js");

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

let passed = 0;
let failed = 0;
const failures = [];
const cleanupIds = [];

function check(label, condition, detail = "") {
    if (condition) {
        passed++;
        console.log(`  PASS  ${label}`);
    } else {
        failed++;
        failures.push(label + (detail ? ` — ${detail}` : ""));
        console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`);
    }
}

function makeReq(ip, userAgent) {
    return {
        ip,
        headers: { "user-agent": userAgent },
        socket: { remoteAddress: ip },
        connection: { remoteAddress: ip }
    };
}

const REAL_IP = "203.0.113.77";
const REAL_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

async function main() {
    console.log("=".repeat(78));
    console.log("END-TO-END: real Supabase, stubbed WhatsApp");
    console.log("=".repeat(78));

    // ── confirm the transport really is stubbed ─────────────────────────────────────────
    check("the WhatsApp sender is the stub, not the real one",
        senderModule.sendUserSecurityWhatsApp !== originalSend);

    // MEASURED: `login_events.user_id` is a BIGINT with an ENFORCED foreign key to `public.users.id`
    // (a probe with user_id 2147483000 failed 23503). Rows therefore cannot be invented; they must
    // point at real users. These accounts are only referenced, never modified.
    const { data: realUsers, error: userErr } = await supabase
        .from("users").select("id, role").order("id", { ascending: true }).limit(4);
    check("real user rows are readable for the FK", !userErr && (realUsers || []).length >= 2,
        userErr ? userErr.message : `only ${(realUsers || []).length} users`);
    if (!realUsers || realUsers.length < 2) {
        console.log("\nCannot continue without at least 2 real users (the FK is enforced).");
        process.exit(1);
    }
    const idA = realUsers[0].id;
    const idB = realUsers[1].id;
    console.log(`  using real user ids ${idA} and ${idB} (referenced only, never modified)`);

    // ── 1. an ADMIN login writes a complete audit row ───────────────────────────────────
    console.log("\n1. ADMIN login → audit row + alert");
    const admin = { id: idA, name: "E2E Admin", phone: "620000000001", role: "admin", email: "e2e-admin@example.test" };
    const before = sent.length;
    const adminResult = await service.sendLoginSecurityNotification(admin, makeReq(REAL_IP, REAL_UA), {
        loginContext: "admin", authMethod: "password"
    });
    check("the service reports success", adminResult.success === true, JSON.stringify(adminResult).slice(0, 160));
    check("it classified the login as admin", adminResult.loginContext === "admin", adminResult.loginContext);
    check("it returned an audit row id", Boolean(adminResult.eventId), String(adminResult.eventId));
    if (adminResult.eventId) cleanupIds.push(adminResult.eventId);
    check("a WhatsApp message was captured", sent.length === before + 1, `${sent.length - before} sent`);

    const adminMsg = sent[sent.length - 1]?.message || "";
    check("the alert is the ADMIN template", adminMsg.includes("Dashboard Admin NexShop"), adminMsg.slice(0, 60));
    check("it shows a MASKED ip", adminMsg.includes("203.0.113.xxx"), "no masked ip");
    check("it does NOT leak the full ip", !adminMsg.includes(REAL_IP));
    check("it carries a SHORT /security/ link", /nexshop\.cloud\/security\/[A-Za-z0-9_-]{8,64}/.test(adminMsg));
    check("it does NOT carry a reset-password token", !adminMsg.includes("reset-password"));
    for (const banned of ["ISP", "ASN", "Organisasi", "Koordinat", "google.com/maps", "Zona waktu", "Kode pos", "Domain jaringan"]) {
        check(`it does NOT contain "${banned}"`, !adminMsg.includes(banned));
    }

    // ── 2. the row in the REAL database holds the full technical detail ────────────────
    console.log("\n2. the audit row keeps what the message dropped");
    const { data: row, error: rowErr } = await supabase
        .from("login_events").select("*").eq("id", adminResult.eventId).single();
    check("the row is readable", !rowErr, rowErr?.message);
    if (row) {
        check("role stored as admin", row.role === "admin", row.role);
        check("full ip stored", row.ip === REAL_IP, String(row.ip));
        check("masked ip stored", row.ip_masked === "203.0.113.xxx", String(row.ip_masked));
        check("raw user-agent stored", (row.user_agent || "").includes("Chrome/126"), String(row.user_agent).slice(0, 40));
        check("browser parsed", Boolean(row.browser), String(row.browser));
        check("os parsed", Boolean(row.os), String(row.os));
        check("a fingerprint was computed", Boolean(row.device_fingerprint), String(row.device_fingerprint));
        check("notification_sent recorded", row.notification_sent === true, String(row.notification_sent));
        check("notification_reason recorded", row.notification_reason === "admin_login", String(row.notification_reason));
        check("risk flagged elevated", row.risk_level === "elevated", String(row.risk_level));
    }

    // ── 3. the security link in the message actually resolves ──────────────────────────
    console.log("\n3. the link in the message works server-side");
    const linkMatch = adminMsg.match(/\/security\/([A-Za-z0-9_-]{8,64})/);
    check("a short id was extracted from the message", Boolean(linkMatch), adminMsg.slice(-60));
    if (linkMatch) {
        const peek = await actions.peekSecurityAction(linkMatch[1]);
        check("peekSecurityAction finds it", peek.status === "valid", JSON.stringify(peek).slice(0, 140));
        check("it is bound to the right user", peek.record?.user_id === admin.id, String(peek.record?.user_id));
        check("it is not yet consumed", !peek.record?.consumed_at, String(peek.record?.consumed_at));
        check("it points at the audit row that was just written",
            peek.record?.login_event_id === adminResult.eventId, String(peek.record?.login_event_id));

        // consuming it must work once and only once
        const first = await actions.consumeSecurityAction(linkMatch[1]);
        check("the first consume succeeds", first.status === "valid", JSON.stringify(first).slice(0, 140));
        const second = await actions.consumeSecurityAction(linkMatch[1]);
        check("the SECOND consume is rejected (single use)", second.status === "used", JSON.stringify(second).slice(0, 140));
        const third = await actions.peekSecurityAction(linkMatch[1]);
        check("and it stays consumed afterwards", third.status === "used", JSON.stringify(third).slice(0, 140));
    }

    // ── 4. a customer on a KNOWN device is recorded but NOT notified ───────────────────
    console.log("\n4. a normal user on a known device → recorded, not notified");
    const customer = { id: idB, name: "E2E User", phone: "620000000002", role: "user", email: "e2e-user@example.test" };

    const firstLogin = await service.sendLoginSecurityNotification(customer, makeReq(REAL_IP, REAL_UA), { loginContext: "user", authMethod: "password" });
    if (firstLogin.eventId) cleanupIds.push(firstLogin.eventId);
    check("the FIRST login notifies (no history)", firstLogin.success === true && firstLogin.status !== "skipped",
        JSON.stringify(firstLogin).slice(0, 140));

    const customerMsg = sent[sent.length - 1]?.message || "";
    check("the customer alert is the USER template", customerMsg.includes("Akun NexShop") && !customerMsg.includes("Dashboard Admin"),
        customerMsg.slice(0, 60));
    check("the customer alert shows NO ip at all", !customerMsg.includes("IP:") && !customerMsg.includes(REAL_IP),
        "an ip leaked into the customer message");
    check("the customer alert has a short link", /nexshop\.cloud\/security\/[A-Za-z0-9_-]{8,64}/.test(customerMsg));

    const beforeSecond = sent.length;
    const secondLogin = await service.sendLoginSecurityNotification(customer, makeReq(REAL_IP, REAL_UA), { loginContext: "user", authMethod: "password" });
    if (secondLogin.eventId) cleanupIds.push(secondLogin.eventId);
    check("the SECOND login is SKIPPED", secondLogin.status === "skipped", JSON.stringify(secondLogin).slice(0, 140));
    check("and it sent no message", sent.length === beforeSecond, `${sent.length - beforeSecond} extra sent`);

    const { data: skipRow } = await supabase.from("login_events").select("notification_sent, notification_reason")
        .eq("id", secondLogin.eventId).single();
    check("the skipped row records notification_sent=false", skipRow?.notification_sent === false, String(skipRow?.notification_sent));
    check("the skipped row records a REASON (the bug that was fixed)",
        skipRow?.notification_reason === "trusted_device", String(skipRow?.notification_reason));

    // ── 5. a forged login_context cannot promote a customer ───────────────────────────
    console.log("\n5. a customer claiming login_context=admin");
    const forger = { id: idB, name: "E2E Forger", phone: "620000000003", role: "user", email: "e2e-forger@example.test" };
    const forged = await service.sendLoginSecurityNotification(forger, makeReq(REAL_IP, REAL_UA), { loginContext: "admin", authMethod: "password" });
    if (forged.eventId) cleanupIds.push(forged.eventId);
    check("the backend overrides it to user", forged.loginContext === "user", forged.loginContext);
    const forgedMsg = sent[sent.length - 1]?.message || "";
    check("no admin template was sent", !forgedMsg.includes("Dashboard Admin NexShop"), forgedMsg.slice(0, 60));
    check("no masked ip was shown", !forgedMsg.includes("203.0.113.xxx"));

    // ── 6. clean up, and prove the cleanup ─────────────────────────────────────────────
    console.log("\n6. cleanup");
    if (cleanupIds.length) {
        const { error: delErr } = await supabase.from("login_events").delete().in("id", cleanupIds);
        check("test rows deleted", !delErr, delErr?.message);
        const { data: left } = await supabase.from("login_events").select("id").in("id", cleanupIds);
        check("no test rows remain in login_events", (left || []).length === 0, `${(left || []).length} left`);
    }
    // Narrow the token cleanup to the ids THIS test created. Deleting by user_id would remove
    // tokens belonging to a real person who happens to share the account.
    const createdTokenIds = [];
    for (const msg of sent) {
        const m = (msg.message || "").match(/\/security\/([A-Za-z0-9_-]{8,64})/);
        if (m) createdTokenIds.push(m[1]);
    }
    if (createdTokenIds.length) {
        const { error: tokErr } = await supabase.from("security_action_tokens").delete().in("id", createdTokenIds);
        check("test tokens deleted", !tokErr, tokErr?.message);
        const { data: tokLeft } = await supabase.from("security_action_tokens").select("id").in("id", createdTokenIds);
        check("no test tokens remain", (tokLeft || []).length === 0, `${(tokLeft || []).length} left`);
    } else {
        check("test tokens deleted", true, "none were created");
    }

    console.log("\n" + "=".repeat(78));
    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    if (failed) {
        console.log("\nFAILURES:");
        failures.forEach((f) => console.log("  - " + f));
    }
    console.log("=".repeat(78));
    process.exit(failed ? 1 : 0);
}

main().catch((error) => {
    console.error("\nUNCAUGHT:", error && error.stack ? error.stack : error);
    process.exit(1);
});
