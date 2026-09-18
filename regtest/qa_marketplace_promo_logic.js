/**
 * Logika promo marketplace — diuji TANPA database.
 *
 * KENAPA
 *   Aturan "promo ini boleh tayang atau tidak" adalah bagian yang paling
 *   gampang salah dan paling mahal akibatnya: promo kedaluwarsa yang masih
 *   tampil membuat pembeli menuntut diskon yang sudah tidak berlaku, dan
 *   promo yang belum mulai tapi sudah tampil membuat admin kaget.
 *
 *   Karena itu aturannya ditaruh di fungsi murni (`isWithinSchedule`,
 *   `isQuotaLeft`) yang bisa diuji tanpa Supabase, lalu dipakai baik oleh
 *   endpoint publik maupun panel admin — satu sumber kebenaran.
 *
 * TIDAK BUTUH DATABASE ATAU JARINGAN
 */

"use strict";

const path = require("path");
const controller = require(path.join(__dirname, "..", "nexshop-backend", "controllers", "marketplacePromoController"));
const { isWithinSchedule, isQuotaLeft, normalizeAccent, isMissingTable, ACCENTS } = controller._internal;

let passed = 0;
let failed = 0;
const failures = [];

function check(label, ok, detail = "") {
    if (ok) { passed++; console.log(`  PASS  ${label}`); }
    else { failed++; failures.push(label + (detail ? ` — ${detail}` : "")); console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`); }
}

const at = (iso) => new Date(iso);

async function main() {
    console.log("=".repeat(74));
    console.log("LOGIKA PROMO MARKETPLACE");
    console.log("=".repeat(74));

    // ── 1. masa tayang ───────────────────────────────────────────────────────────────
    console.log("\n1. masa tayang");
    const now = at("2026-09-19T10:00:00Z");

    check("tanpa jadwal -> selalu tayang",
        isWithinSchedule({ starts_at: null, ends_at: null }, now) === true);
    check("belum mulai -> TIDAK tayang",
        isWithinSchedule({ starts_at: "2026-09-20T00:00:00Z", ends_at: null }, now) === false);
    check("sudah lewat -> TIDAK tayang",
        isWithinSchedule({ starts_at: null, ends_at: "2026-09-18T00:00:00Z" }, now) === false);
    check("sedang berjalan -> tayang",
        isWithinSchedule({ starts_at: "2026-09-18T00:00:00Z", ends_at: "2026-09-25T00:00:00Z" }, now) === true);
    check("mulai tepat sekarang -> tayang",
        isWithinSchedule({ starts_at: "2026-09-19T10:00:00Z", ends_at: null }, now) === true);
    check("berakhir tepat sekarang -> TIDAK tayang",
        isWithinSchedule({ starts_at: null, ends_at: "2026-09-19T10:00:00Z" }, now) === false,
        "promo yang berakhir detik ini tidak boleh masih tampil");

    // ── 2. kuota ─────────────────────────────────────────────────────────────────────
    console.log("\n2. kuota klaim");
    check("tanpa batas -> selalu ada",
        isQuotaLeft({ max_claims: null, claimed_count: 999 }) === true);
    check("max_claims undefined -> tanpa batas",
        isQuotaLeft({ claimed_count: 5 }) === true);
    check("kuota belum habis -> ada",
        isQuotaLeft({ max_claims: 100, claimed_count: 99 }) === true);
    check("kuota TEPAT habis -> TIDAK ada",
        isQuotaLeft({ max_claims: 100, claimed_count: 100 }) === false);
    check("kuota terlampaui -> TIDAK ada",
        isQuotaLeft({ max_claims: 100, claimed_count: 101 }) === false);
    check("claimed_count kosong dianggap 0",
        isQuotaLeft({ max_claims: 10, claimed_count: null }) === true);

    // ── 3. warna aksen ───────────────────────────────────────────────────────────────
    console.log("\n3. warna aksen");
    check("nilai dikenal diteruskan", normalizeAccent("amber") === "amber");
    check("huruf besar tetap dikenali", normalizeAccent("AMBER") === "amber");
    check("spasi dipangkas", normalizeAccent("  rose  ") === "rose");
    check("nilai tak dikenal -> primary", normalizeAccent("chartreuse") === "primary");
    check("kosong -> primary", normalizeAccent("") === "primary");
    check("null -> primary", normalizeAccent(null) === "primary");
    check("hanya 5 aksen yang dijanjikan", ACCENTS.length === 5, ACCENTS.join(", "));

    // ── 4. deteksi tabel belum dimigrasi ─────────────────────────────────────────────
    console.log("\n4. deteksi migrasi belum jalan (harus jadi 503, bukan 500)");
    check("42P01 (relation does not exist)", isMissingTable({ code: "42P01" }) === true);
    check("PGRST205 (tidak ada di schema cache)", isMissingTable({ code: "PGRST205" }) === true);
    check("42703 (kolom tidak ada)", isMissingTable({ code: "42703" }) === true);
    check("pesan 'does not exist'", isMissingTable({ message: 'relation "public.marketplace_promos" does not exist' }) === true);
    check("pesan 'could not find the table'", isMissingTable({ message: "Could not find the table 'public.marketplace_promos'" }) === true);
    check("error lain TIDAK dianggap belum migrasi", isMissingTable({ code: "23505", message: "duplicate key" }) === false);
    check("error null aman", isMissingTable(null) === false);

    // ── 5. endpoint publik tidak membocorkan angka internal ──────────────────────────
    console.log("\n5. bentuk respons");
    const publicHandler = controller.getPublicPromos.toString();
    check("endpoint publik menyaring is_active di query",
        /eq\("is_active",\s*true\)/.test(publicHandler));
    check("endpoint publik TIDAK mengirim claimed_count ke pengunjung",
        !/claimed_count:/.test(publicHandler.replace(/select\([^)]*\)/g, "")),
        "angka klaim adalah data bisnis internal");

    console.log("\n" + "=".repeat(74));
    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    if (failed) { console.log("\nFAILURES:"); failures.forEach((f) => console.log("  - " + f)); }
    console.log("=".repeat(74));
    process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error("UNCAUGHT", e?.stack || e); process.exit(1); });
