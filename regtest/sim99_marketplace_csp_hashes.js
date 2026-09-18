/**
 * Setiap <script> inline di marketplace.html harus diizinkan CSP di nginx.
 *
 * BUG YANG DIJAGA
 *   CSP memakai hash SHA-256 per script inline. Begitu isi marketplace.html
 *   berubah — sekecil apa pun, termasuk menambah satu field — hash-nya berubah
 *   dan hash lama tidak lagi cocok. Browser lalu MEMBLOKIR seluruh script:
 *   halaman tampil, tapi tidak ada tombol, pencarian, katalog, atau checkout
 *   yang berfungsi. Ini sempat terjadi dan baru ketahuan dari layar kosong.
 *
 *   `sim98_csp_hash_consistency.js` hanya memeriksa SATU script (yang memuat
 *   `openMarketplaceDetail`). File ini memeriksa SEMUA script inline, jadi
 *   perubahan di blok mana pun ketahuan.
 *
 * KENAPA JUGA MEMERIKSA KUTIP
 *   Kesalahan yang benar-benar terjadi: hash baru disisipkan ke DALAM kutip milik
 *   hash lama, menghasilkan `'sha256-BARU= sha256-LAMA='`. Keduanya jadi tidak
 *   valid dan Chrome mengabaikan keduanya — halaman mati total. Jadi test ini
 *   memastikan setiap hash berdiri sendiri dalam sepasang kutipnya sendiri.
 */

"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "nexshop-frontend/marketplace.html"), "utf8");
const nginx = fs.readFileSync(path.join(root, "nginx-nexshop.conf"), "utf8");

// ── 1. setiap script inline punya hash-nya sendiri, dan hash itu ada di CSP ──────────
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .map((m) => m[1])
    .filter((body) => body.trim().length > 0);

assert.ok(scripts.length > 0, "marketplace.html harus punya minimal satu script inline");

const missing = [];
for (const body of scripts) {
    const hash = `sha256-${crypto.createHash("sha256").update(body.replace(/\r\n/g, "\n"), "utf8").digest("base64")}`;
    if (!nginx.includes(hash)) {
        missing.push({ hash, preview: body.trim().slice(0, 70).replace(/\s+/g, " ") });
    }
}

assert.deepStrictEqual(
    missing,
    [],
    `CSP nginx tidak mengizinkan ${missing.length} script inline marketplace.html.\n` +
    `Tambahkan hash berikut ke script-src di nginx-nexshop.conf:\n` +
    missing.map((m) => `  ${m.hash}   <- ${m.preview}...`).join("\n")
);

// ── 2. hash marketplace yang spesifik (regresi yang pernah terjadi) ─────────────────
const catalogScript = scripts.find((b) => b.includes("openMarketplaceDetail"));
assert.ok(catalogScript, "script katalog marketplace harus ada");
const catalogHash = `sha256-${crypto.createHash("sha256").update(catalogScript.replace(/\r\n/g, "\n"), "utf8").digest("base64")}`;
assert.ok(nginx.includes(catalogHash), `CSP harus mengizinkan script katalog (${catalogHash})`);

// ── 3. TIDAK ada entri CSP yang kehilangan kutip ────────────────────────────────────
// Entri valid: 'sha256-....='  (satu hash di dalam satu pasang kutip)
// Entri rusak: 'sha256-a= sha256-b='  (dua hash menempel dalam satu pasang kutip)
const scriptSrc = /script-src ([^;]*)/.exec(nginx)?.[1] || "";
assert.ok(scriptSrc.length > 0, "direktif script-src harus ada di nginx-nexshop.conf");

const malformed = [...scriptSrc.matchAll(/'sha256-[^']*\s+sha256-[^']*'/g)].map((m) => m[0]);
assert.deepStrictEqual(
    malformed,
    [],
    `CSP punya ${malformed.length} entri yang kutipnya rusak (dua hash dalam satu kutip):\n` +
    malformed.map((m) => `  ${m}`).join("\n")
);

// Setiap hash di script-src harus terbungkus kutip lengkap.
const hashesInCsp = [...scriptSrc.matchAll(/sha256-[A-Za-z0-9+/=]{43}=/g)].map((m) => m[0]);
const quotedHashes = [...scriptSrc.matchAll(/'(sha256-[A-Za-z0-9+/=]{43}=)'/g)].map((m) => m[1]);
assert.strictEqual(
    hashesInCsp.length,
    quotedHashes.length,
    `ada ${hashesInCsp.length} hash tapi hanya ${quotedHashes.length} yang berkutip lengkap — ` +
    `hash tanpa kutip DIABAIKAN browser`
);

console.log(
    `sim99_marketplace_csp_hashes: passed ` +
    `(${scripts.length} script inline, ${quotedHashes.length} hash CSP berkutip, 0 rusak)`
);
