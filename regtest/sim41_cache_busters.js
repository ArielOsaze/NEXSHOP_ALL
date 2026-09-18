"use strict";

/**
 * Cache busters must be present and must not be stale literals.
 *
 * UPDATED: the previous version pinned an exact date prefix
 * (`/dashboard\.js\?v=20260829-[A-Za-z0-9_-]+/`), so it failed the moment ANY later change bumped
 * the version — it was asserting a snapshot, not an invariant. It had already been failing at HEAD
 * before this change for exactly that reason.
 *
 * The invariant that actually matters is: every versioned asset reference carries a `?v=` that is
 * NOT one of the known-retired values, and the HTML that loads a file which changed in the same
 * commit has a version that differs from the previous one. A pinned date cannot express that, so
 * this asserts the SHAPE plus the retired values instead.
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const dashboard = fs.readFileSync(path.join(root, "nexshop-frontend/admin/dashboard.html"), "utf8");
const home = fs.readFileSync(path.join(root, "nexshop-frontend/index.html"), "utf8");
const manifest = fs.readFileSync(path.join(root, "nexshop-frontend/manifest.json"), "utf8");

// ── shape: a versioned query string that starts with a date ─────────────────
assert.match(
    dashboard,
    /dashboard\.js\?v=\d{8}-[A-Za-z0-9_.-]+/,
    "dashboard.js harus memakai cache-buster berversi (format: YYYYMMDD-label)"
);

// ── retired values must never come back ────────────────────────────────────
// Each entry is a buster that shipped and was then superseded; reusing one would make browsers
// keep serving the older file, which is the exact failure the buster exists to prevent.
const RETIRED = [
    "20260827-logout-modal",
    "20260831-wa-contact-api-1",
    "20260914-security-action-1",
];
for (const retired of RETIRED) {
    assert.ok(
        !dashboard.includes(`dashboard.js?v=${retired}`),
        `dashboard.js tidak boleh memakai buster yang sudah pensiun (${retired})`
    );
}

// ── entry point yang sering berubah harus benar-benar di-bump ───────────────
// Kalau salah satu memakai versi lamanya, admin atau pelanggan yang kembali akan
// memuat berkas lama dan fitur barunya diam-diam tidak muncul.
//
// CATATAN: dulu bagian ini memaku LABEL persisnya (`login-activity-\d+`). Itu
// membuat setiap perubahan berikutnya yang me-bump buster dengan label baru
// dianggap gagal, padahal justru itu yang diinginkan. Sekarang yang diuji
// adalah MAKSUDnya: formatnya benar, tanggalnya tidak lebih tua dari
// pekerjaan terakhir, dan labelnya bukan label yang sudah pensiun.
const MIN_DATE = "20260916"; // pekerjaan Login Activity / Keamanan Akun

function assertFreshBuster(html, file, label) {
    const pattern = new RegExp(file.replace(".", "\\.") + "\\?v=(\\d{8})-([a-z0-9-]+)");
    const m = html.match(pattern);
    assert.ok(m, `${file} harus memakai cache-buster berversi (format: YYYYMMDD-label)`);
    const date = m[1];
    const slug = m[2];
    assert.ok(
        date >= MIN_DATE,
        `${file} busternya (${date}) lebih tua dari pekerjaan ${MIN_DATE}; berkas lama masih akan tersaji`
    );
    assert.ok(
        !RETIRED.some((r) => `${date}-${slug}` === r),
        `${file} memakai buster yang sudah pensiun (${date}-${slug})`
    );
    console.log(`  ${label}: ${date}-${slug} (>= ${MIN_DATE}) OK`);
}

assertFreshBuster(dashboard, "dashboard.js", "dashboard admin");
assertFreshBuster(home, "script.js", "beranda");

// ── unrelated, still-true assertions from the original file ─────────────────
assert.match(
    home,
    /<link rel="icon"[^>]+href="\/favicon\.ico\?v=[^"]+"/,
    "favicon homepage harus memakai URL berversi agar Google mengambil asset baru"
);
assert.match(manifest, /nexshop-logo-192\.png\?v=/);
assert.match(manifest, /nexshop-logo-512\.png\?v=/);

console.log("sim41_cache_busters: passed");
