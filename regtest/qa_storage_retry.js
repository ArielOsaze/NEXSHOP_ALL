/**
 * Retry hanya untuk kegagalan yang layak diulang.
 *
 * KENAPA TEST INI ADA
 *   Perbaikan "tambahkan retry" gampang terlihat benar padahal salah: kalau SEMUA error
 *   diulang, permintaan yang ditolak (bucket salah, file duplikat, akses ditolak) akan
 *   diulang 3x dan admin menunggu 2 detik lebih lama hanya untuk pesan error yang sama.
 *   Jadi yang diuji di sini bukan cuma "berhasil kalau dicoba lagi", tapi juga
 *   "TIDAK dicoba lagi kalau memang tidak akan berhasil".
 *
 * TIDAK BUTUH JARINGAN ATAU DATABASE
 *   Operasinya disuntik sebagai fungsi biasa, jadi test ini jalan di mana saja dan
 *   tidak bisa menyentuh Supabase sungguhan.
 */

"use strict";

const { withStorageRetry, isTransientStorageError, RETRY_DELAYS_MS } =
    require("../nexshop-backend/utils/storageRetry");

let passed = 0;
let failed = 0;
const failures = [];

function check(label, condition, detail = "") {
    if (condition) {
        passed++;
        console.log(`  PASS  ${label}`);
    } else {
        failed++;
        failures.push(`${label}${detail ? ` — ${detail}` : ""}`);
        console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`);
    }
}

/** Error seperti yang dibuat Supabase Storage saat koneksinya gagal. */
function connectTimeoutError() {
    const cause = new Error("Connect Timeout Error (attempted addresses: 104.18.38.10:443, timeout: 10000ms)");
    cause.code = "UND_ERR_CONNECT_TIMEOUT";
    const fetchFailed = new TypeError("fetch failed");
    fetchFailed.cause = cause;
    const storageError = new Error("fetch failed");
    storageError.cause = fetchFailed;
    storageError.originalError = fetchFailed;
    storageError.__isStorageError = true;
    return storageError;
}

/** Error yang TIDAK boleh diulang: bucket tidak ada (4xx). */
function bucketNotFoundError() {
    const error = new Error("Bucket not found");
    error.status = 400;
    error.statusCode = "404";
    return error;
}

// Retry tanpa jeda supaya test-nya cepat; jadwal aslinya diuji terpisah.
const NO_WAIT = [0, 0];

async function main() {
    console.log("=".repeat(74));
    console.log("STORAGE RETRY");
    console.log("=".repeat(74));

    // ── 1. klasifikasi error ───────────────────────────────────────────────────────────
    console.log("\n1. mana yang layak diulang");
    check("connect timeout (bersarang di cause) -> layak diulang", isTransientStorageError(connectTimeoutError()));
    check("'fetch failed' polos -> layak diulang", isTransientStorageError(new TypeError("fetch failed")));
    check("status 503 -> layak diulang", isTransientStorageError(Object.assign(new Error("x"), { status: 503 })));
    check("status 429 -> layak diulang", isTransientStorageError(Object.assign(new Error("x"), { status: 429 })));
    check("ECONNRESET -> layak diulang", isTransientStorageError(Object.assign(new Error("x"), { code: "ECONNRESET" })));
    check("bucket tidak ada (400) -> TIDAK diulang", !isTransientStorageError(bucketNotFoundError()));
    check("akses ditolak (403) -> TIDAK diulang", !isTransientStorageError(Object.assign(new Error("denied"), { status: 403 })));
    check("duplikat (409) -> TIDAK diulang", !isTransientStorageError(Object.assign(new Error("dup"), { status: 409 })));
    check("error biasa -> TIDAK diulang", !isTransientStorageError(new Error("something else")));

    // ── 2. berhasil di percobaan pertama: tidak ada percobaan tambahan ─────────────────
    console.log("\n2. kalau berhasil, jangan ulangi apa pun");
    let calls = 0;
    const okValue = await withStorageRetry("t", async () => { calls++; return "ok"; }, NO_WAIT);
    check("hasil dikembalikan apa adanya", okValue === "ok", String(okValue));
    check("hanya 1 percobaan", calls === 1, `${calls} percobaan`);

    // ── 3. gagal sekali lalu berhasil (kasus yang menimpa user) ───────────────────────
    console.log("\n3. gagal sekali karena jaringan, lalu berhasil");
    calls = 0;
    const recovered = await withStorageRetry("t", async () => {
        calls++;
        if (calls === 1) throw connectTimeoutError();
        return "berhasil";
    }, NO_WAIT);
    check("akhirnya berhasil", recovered === "berhasil", String(recovered));
    check("tepat 2 percobaan", calls === 2, `${calls} percobaan`);

    // ── 4. gagal terus: menyerah dan melempar error TERAKHIR ──────────────────────────
    console.log("\n4. kalau jaringannya benar-benar mati");
    calls = 0;
    let thrown = null;
    try {
        await withStorageRetry("t", async () => { calls++; throw connectTimeoutError(); }, NO_WAIT);
    } catch (error) { thrown = error; }
    check("melempar error", thrown !== null);
    check("jumlah percobaan = 1 awal + jumlah jeda", calls === RETRY_DELAYS_MS.length + 1,
        `${calls} percobaan, jeda ${RETRY_DELAYS_MS.length}`);
    check("error yang dilempar tetap error aslinya", thrown && /fetch failed/.test(thrown.message),
        thrown && thrown.message);

    // ── 5. YANG PALING PENTING: jangan ulangi error yang tidak akan berubah ───────────
    console.log("\n5. error permanen: TIDAK boleh diulang");
    calls = 0;
    thrown = null;
    try {
        await withStorageRetry("t", async () => { calls++; throw bucketNotFoundError(); }, NO_WAIT);
    } catch (error) { thrown = error; }
    check("hanya 1 percobaan (tidak menunggu sia-sia)", calls === 1, `${calls} percobaan`);
    check("error aslinya diteruskan apa adanya", thrown && thrown.message === "Bucket not found",
        thrown && thrown.message);

    // ── 6. jadwal jeda yang benar-benar dipakai di produksi ───────────────────────────
    console.log("\n6. jadwal jeda");
    check("ada 2 ulangan (total 3 percobaan)", RETRY_DELAYS_MS.length === 2, String(RETRY_DELAYS_MS.length));
    check("jeda menaik, bukan tetap", RETRY_DELAYS_MS[1] > RETRY_DELAYS_MS[0],
        JSON.stringify(RETRY_DELAYS_MS));
    const worstCaseMs = 3 * 10000 + RETRY_DELAYS_MS.reduce((a, b) => a + b, 0);
    check("kasus terburuk di bawah 40 detik (klien tidak menggantung)", worstCaseMs < 40000,
        `${worstCaseMs}ms`);

    // ── 7. label dipakai di log ───────────────────────────────────────────────────────
    console.log("\n7. label pada log");
    const logs = [];
    const originalWarn = console.warn;
    console.warn = (line) => logs.push(line);
    try {
        calls = 0;
        await withStorageRetry("upload product", async () => {
            calls++;
            if (calls === 1) throw connectTimeoutError();
            return "ok";
        }, NO_WAIT);
    } finally {
        console.warn = originalWarn;
    }
    check("log menyebut label operasinya", logs.some((l) => l.includes("upload product")),
        logs.join(" | ").slice(0, 120));
    check("log menyebut percobaan ke-berapa", logs.some((l) => /percobaan 1/.test(l)),
        logs.join(" | ").slice(0, 120));

    console.log("\n" + "=".repeat(74));
    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    if (failed) {
        console.log("\nFAILURES:");
        failures.forEach((f) => console.log("  - " + f));
    }
    console.log("=".repeat(74));
    process.exit(failed ? 1 : 0);
}

main().catch((error) => {
    console.error("\nUNCAUGHT:", error && error.stack ? error.stack : error);
    process.exit(1);
});
