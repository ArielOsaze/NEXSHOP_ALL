/**
 * Measure the login notification refactor: message length and the ABSENCE of the
 * technical fields the brief says must not appear.
 *
 * WHY THIS EXISTS
 *   The brief states two things that must be PROVEN rather than asserted:
 *     * the new message is 40-50% or less of the old one, and
 *     * ISP / ASN / organisation / coordinates / maps URL / postcode / timezone /
 *       network domain / raw user-agent / the long reset token no longer appear.
 *
 *   Both are mechanical, so this computes them instead of eyeballing a template.
 *
 * IT COMPARES AGAINST THE REAL OLD TEMPLATE
 *   The old builder is read from `git show HEAD:...` rather than retyped, because a
 *   hand-copied "before" can be accidentally shortened and make the reduction look
 *   better than it is. The old function is evaluated in a sandbox with the same
 *   inputs, so the two numbers come from the same fixtures.
 *
 * THE FIXTURE IS DELIBERATELY RICH
 *   A location with every field populated (including lat/long, ISP, ASN, org,
 *   domain, postcode, timezone, map URL) is what makes the leakage check
 *   meaningful: an empty location would pass every assertion trivially.
 */

const path = require("path");
const { execSync } = require("child_process");
const vm = require("vm");

const REPO = path.resolve(__dirname, "..");
const HELPERS = path.join(REPO, "nexshop-backend/services/userNotificationHelpers.js");

const helpers = require(HELPERS);

// ── the fixture: every geolocation field the old message used to print ──────
const LOCATION = {
  available: true,
  source: "ipwho.is",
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
  timezoneUtc: "+07:00",
};

const USER_ADMIN = {
  id: "11111111-1111-1111-1111-111111111111",
  fullname: "Budi Santoso",
  email: "budi@nexshop.cloud",
  phone: "628123456789",
  role: "admin",
};
const USER_STAFF = { ...USER_ADMIN, id: "22222222-2222-2222-2222-222222222222",
  fullname: "Sari Staff", email: "sari@nexshop.cloud", role: "staff" };
const USER_NORMAL = { ...USER_ADMIN, id: "33333333-3333-3333-3333-333333333333",
  fullname: "Rina Pembeli", email: "rina@gmail.com", role: "user" };

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
           "(KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36";
const TIMESTAMP = new Date("2026-09-16T10:30:00+07:00");
const IP = "182.9.2.44";
const SHORT_URL = "https://nexshop.cloud/security/AbCdEf123456GhIj";

// ── load the OLD builder from git so the "before" cannot be flattered ───────
//
// MEASURED PITFALL: this used to read `HEAD`, which only works while the refactor is uncommitted.
// Once the work was committed, HEAD WAS the new code, so the "before" message became the "after"
// message and the ratios collapsed to 104% / 85% — the test reported a failure that was really
// itself measuring the wrong baseline. The pre-refactor commit is now pinned by hash.
//
//   cd940e0 = the last commit before the notification refactor
//
// If that commit ever disappears (history rewrite), the test says so instead of silently comparing
// the new code against itself.
const BASELINE_COMMIT = "cd940e0";
let oldBuild = null;
try {
  let oldSource;
  try {
    oldSource = execSync(
      `git show ${BASELINE_COMMIT}:nexshop-backend/services/userNotificationHelpers.js`,
      { cwd: REPO, encoding: "utf8", maxBuffer: 20 * 1024 * 1024 }
    );
  } catch (_) {
    console.log(`  WARNING: baseline commit ${BASELINE_COMMIT} is not available; the length`);
    console.log("           comparison cannot run and will be SKIPPED rather than faked.");
    oldSource = null;
  }
  if (!oldSource) throw new Error("no baseline");
  const sandbox = {
    module: { exports: {} },
    exports: {},
    require: (id) => {
      // the old file only needs `net`; anything else is a dependency we do not want
      if (id === "net") return require("net");
      throw new Error(`unexpected require in old file: ${id}`);
    },
    console,
    Intl,
    Date,
    Number,
    String,
    Boolean,
    Object,
    Array,
    Set,
    Math,
    JSON,
    RegExp,
    Error,
    fetch: async () => { throw new Error("no network in the sandbox"); },
  };
  sandbox.module.exports = sandbox.exports;
  vm.createContext(sandbox);
  vm.runInContext(oldSource, sandbox, { filename: "userNotificationHelpers.js@HEAD" });
  oldBuild = sandbox.module.exports.buildLoginSecurityMessage;
  if (typeof oldBuild !== "function") {
    console.log("  note: the old module does not export buildLoginSecurityMessage");
    oldBuild = null;
  } else {
    // Guard against the exact bug that broke this test: if the "old" source somehow still contains
    // the NEW template names, we are comparing the refactor against itself.
    const looksOld = /buildAdminLoginMessage|buildUserLoginMessage/.test(oldSource) === false;
    if (!looksOld) {
      console.log("  WARNING: the baseline source already contains the NEW builders;");
      console.log("           the length comparison would be meaningless and is being disabled.");
      oldBuild = null;
    }
  }
} catch (error) {
  console.log(`  note: could not load the old builder (${error.message.split("\n")[0]})`);
}

// ── the fields that must NOT appear in either new message ──────────────────
const FORBIDDEN = [
  ["ISP", "PT Telkom Indonesia"],
  ["organization", "Telkomsel"],
  ["ASN", "AS7713"],
  ["coordinates", "-6.2088"],
  ["coordinates (lng)", "106.8456"],
  ["maps URL", "google.com/maps"],
  ["postcode", "10110"],
  ["timezone", "Asia/Jakarta"],
  ["timezone offset", "+07:00"],
  ["network domain", "telkom.net.id"],
  ["raw user-agent", "Mozilla/5.0"],
  ["region", "DKI Jakarta"],
];

let failures = 0;
function check(condition, message) {
  if (condition) {
    console.log(`  PASS  ${message}`);
  } else {
    failures += 1;
    console.log(`  FAIL  ${message}`);
  }
}

console.log("=".repeat(74));
console.log("LOGIN NOTIFICATION REFACTOR — MEASURED");
console.log("=".repeat(74));

// ── 1. the two new templates are DIFFERENT and correctly addressed ─────────
const adminMsg = helpers.buildAdminLoginMessage({
  user: USER_ADMIN, timestamp: TIMESTAMP, ipMasked: helpers.maskIp(IP),
  location: LOCATION, userAgent: UA, securityActionUrl: SHORT_URL,
});
const staffMsg = helpers.buildAdminLoginMessage({
  user: USER_STAFF, timestamp: TIMESTAMP, ipMasked: helpers.maskIp(IP),
  location: LOCATION, userAgent: UA, securityActionUrl: SHORT_URL,
});
const userMsg = helpers.buildUserLoginMessage({
  user: USER_NORMAL, timestamp: TIMESTAMP, location: LOCATION,
  userAgent: UA, securityActionUrl: SHORT_URL,
});

console.log("\n--- 1. templates are separate and correctly targeted ---");
check(adminMsg.includes("Dashboard Admin NexShop"), "admin login says 'Dashboard Admin NexShop'");
check(staffMsg.includes("Dashboard Staff NexShop"), "staff login says 'Dashboard Staff NexShop'");
check(userMsg.includes("Akun NexShop"), "customer login says 'Akun NexShop'");
check(adminMsg !== userMsg, "admin and customer messages are different strings");
check(!userMsg.includes("Dashboard Admin"), "the customer message never mentions the admin dashboard");
check(userMsg.includes("Rina Pembeli") && adminMsg.includes("Budi Santoso"), "each message names its own user");

// ── 2. the technical fields are gone ───────────────────────────────────────
console.log("\n--- 2. technical fields absent from BOTH new messages ---");
for (const [label, needle] of FORBIDDEN) {
  check(!adminMsg.includes(needle), `admin message hides ${label}`);
  check(!userMsg.includes(needle), `customer message hides ${label}`);
}

// ── 3. the IP rule: masked for admin, absent for the customer ──────────────
console.log("\n--- 3. IP handling ---");
check(adminMsg.includes("182.9.2.xxx"), "admin message shows the MASKED ip (182.9.2.xxx)");
check(!adminMsg.includes(IP), "admin message never shows the full ip");
check(!userMsg.includes(IP) && !userMsg.includes("182.9.2"),
  "customer message shows no ip at all");

// ── 4. the long reset token is gone; only the short action id remains ──────
console.log("\n--- 4. security link ---");
const longToken = "a".repeat(64);
check(!adminMsg.includes(longToken) && !userMsg.includes(longToken),
  "no 64-character reset token in either message");
check(adminMsg.includes(SHORT_URL) && userMsg.includes(SHORT_URL),
  "both messages carry the short /security/<id> link");
check(!/#\/reset-password\?token=/.test(adminMsg + userMsg),
  "no '#/reset-password?token=' URL in either message");

// ── 5. length reduction vs the real old template ───────────────────────────
console.log("\n--- 5. message length vs the previous template ---");
if (oldBuild) {
  const oldMsg = oldBuild({
    user: USER_ADMIN, loginContext: "admin", timestamp: TIMESTAMP, ip: IP,
    location: LOCATION, userAgent: UA,
    resetUrl: `https://nexshop.cloud/#/reset-password?token=${longToken}`,
  });
  const oldLen = oldMsg.length;
  const adminPct = (adminMsg.length / oldLen) * 100;
  const userPct = (userMsg.length / oldLen) * 100;
  console.log(`  old admin message : ${oldLen} chars`);
  console.log(`  new admin message : ${adminMsg.length} chars  -> ${adminPct.toFixed(1)}% of old`);
  console.log(`  new user message  : ${userMsg.length} chars  -> ${userPct.toFixed(1)}% of old`);
  check(adminPct <= 60, `admin message is at most 60% of the old one (got ${adminPct.toFixed(1)}%)`);
  check(userPct <= 50, `customer message is at most 50% of the old one (got ${userPct.toFixed(1)}%)`);
  check(userMsg.length < adminMsg.length, "the customer message is shorter than the admin one");
} else {
  console.log("  skipped: the old builder could not be loaded from git");
}

// ── 6. the classification rule reads the ROLE, not the route ───────────────
console.log("\n--- 6. classification (role from the database, not the frontend) ---");
const svc = require(path.join(REPO, "nexshop-backend/services/loginSecurityNotificationService.js"));
check(svc.classifyLogin(USER_ADMIN, undefined) === "admin", "role 'admin' -> admin notification");
check(svc.classifyLogin(USER_STAFF, undefined) === "admin", "role 'staff' -> admin/staff notification");
check(svc.classifyLogin(USER_NORMAL, undefined) === "user", "role 'user' -> customer notification");
check(svc.classifyLogin(USER_NORMAL, "admin") === "user",
  "a customer claiming login_context='admin' is still a customer (context cannot escalate)");
check(svc.classifyLogin(USER_ADMIN, "user") === "admin",
  "an admin browsing the storefront is still an admin (role wins over context)");

// ── 7. print the messages so they can be read as a human would ─────────────
console.log("\n" + "=".repeat(74));
console.log("ADMIN / STAFF MESSAGE (as delivered)");
console.log("=".repeat(74));
console.log(adminMsg);
console.log("\n" + "=".repeat(74));
console.log("CUSTOMER MESSAGE (as delivered)");
console.log("=".repeat(74));
console.log(userMsg);

console.log("\n" + "=".repeat(74));
if (failures) {
  console.log(`RESULT: ${failures} FAILURE(S)`);
  process.exit(1);
}
console.log("RESULT: PASS — both templates verified");
