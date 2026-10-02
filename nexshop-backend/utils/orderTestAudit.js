"use strict";

// ===========================================================
// JEJAK AUDIT TEST ORDER — hash chain
//
// Setiap aksi atas sebuah test order (dibuat, ditandai lunas,
// dibatalkan, dst) menulis satu baris ke order_test_audit_logs.
// Tiap baris mengikat dirinya ke baris sebelumnya lewat `prev_hash`,
// dan `entry_hash` dihitung dari seluruh isi baris + prev_hash.
//
// Akibatnya: mengubah isi baris, menghapus baris, atau menukar urutan
// baris akan MEMUTUS rantai dan langsung terlihat lewat verifyAuditChain().
// Ini kebalikan dari "log yang bisa dihapus diam-diam": justru karena
// test order sengaja tidak muncul di daftar operasional, jejaknya harus
// paling kuat, bukan paling lemah.
//
// Dua hal penting supaya hash bisa dihitung ulang persis sama:
// 1. Waktu memakai kolom `occurred_at` (TEXT) yang kita tulis sendiri,
//    bukan `created_at` dari database yang formatnya bisa dinormalisasi
//    berbeda saat dibaca kembali.
// 2. `detail` diserialisasi dengan stableStringify (kunci diurutkan
//    rekursif) karena jsonb Postgres mengubah urutan kunci.
//
// Fungsi di file ini MURNI (tanpa database) supaya bisa diuji regtest.
// ===========================================================

const crypto = require("crypto");

const GENESIS_HASH = "GENESIS";

// Semua kolom yang ikut di-hash WAJIB ikut dibaca kembali oleh pemanggil
// (readTestOrderAudit memakai select("*")). Kalau suatu saat kolom baru
// ditambahkan ke tabel audit, masukkan juga ke canonicalEntry — kalau
// tidak, kolom itu bisa diubah tanpa memutus rantai.
const AUDIT_COLUMNS = Object.freeze([
    "order_id",
    "action",
    "actor_user_id",
    "actor_email",
    "occurred_at",
    "detail",
    "prev_hash"
]);

function stableStringify(value) {
    // Sengaja sempit: hanya nilai JSON murni yang boleh masuk hash.
    // `undefined` (mis. dari data database yang bentuknya tidak terduga)
    // membuat JSON.stringify mengembalikan undefined, dan itu bikin
    // canonical string ambigu — lebih baik gagal jelas.
    if (value === null) return "null";
    if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
    if (typeof value === "object") {
        const keys = Object.keys(value).sort();
        return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
    }
    if (["string", "number", "boolean"].includes(typeof value)) return JSON.stringify(value);
    throw new TypeError(`stableStringify: tipe tidak didukung (${typeof value})`);
}

function canonicalEntry(entry) {
    const row = entry || {};
    return [
        String(row.order_id || ""),
        String(row.action || ""),
        String(row.actor_user_id == null ? "" : row.actor_user_id),
        String(row.actor_email || ""),
        String(row.occurred_at || ""),
        stableStringify(row.detail || {}),
        String(row.prev_hash || GENESIS_HASH)
    ].join("|");
}

function computeEntryHash(entry) {
    return crypto.createHash("sha256").update(canonicalEntry(entry), "utf8").digest("hex");
}

// entries: baris apa adanya dari database (urutan bebas; akan diurutkan
// berdasarkan id). Mengembalikan daftar masalah, bukan melempar error,
// supaya pemanggil bisa menampilkan hasilnya apa adanya.
function verifyAuditChain(entries) {
    const sorted = [...(Array.isArray(entries) ? entries : [])].sort(
        (a, b) => Number(a.id || 0) - Number(b.id || 0)
    );

    const issues = [];
    let expectedPrev = GENESIS_HASH;

    for (const entry of sorted) {
        const prevHash = String(entry.prev_hash || GENESIS_HASH);
        if (prevHash !== expectedPrev) {
            issues.push({ id: entry.id, code: "PREV_HASH_MISMATCH", expected: expectedPrev, found: prevHash });
        }
        if (computeEntryHash(entry) !== entry.entry_hash) {
            issues.push({ id: entry.id, code: "ENTRY_HASH_MISMATCH" });
        }
        expectedPrev = entry.entry_hash;
    }

    return { valid: issues.length === 0, issues, checked: sorted.length };
}

module.exports = { GENESIS_HASH, AUDIT_COLUMNS, stableStringify, computeEntryHash, verifyAuditChain };
