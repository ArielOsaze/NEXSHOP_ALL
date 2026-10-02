/**
 * REGTEST 36: MODE TEST ORDER & JEJAK AUDIT HASH-CHAIN
 *
 * Menjaga sifat-sifat yang membuat fitur test order aman dipakai:
 *
 *  A. Gerbang akses: hanya role `admin` + email di NEXSHOP_OWNER_EMAILS
 *     yang boleh memakai mode test. Staff, user biasa, dan admin dengan
 *     email lain ditolak — termasuk saat env allowlist kosong.
 *  B. Parser mode: nilai tak dikenal TIDAK diam-diam jatuh ke "live".
 *  C. Penyaring: stripTestOrders membuang test order, isTestOrder
 *     menganggap baris tanpa order_mode sebagai live (kompatibel
 *     dengan deployment yang belum menjalankan migration 035).
 *  D. Hash chain: baris yang diubah / dihapus / ditukar urutannya
 *     terdeteksi sebagai rantai rusak.
 *  E. Gerbang middleware: nama field yang dipakai UI (order_mode) memang
 *     yang diperiksa gerbang, dan checkout biasa (tanpa field itu) lolos
 *     tanpa menyentuh database.
 *
 * Tidak butuh jaringan maupun database.
 * Jalankan: node regtest/sim36_order_test_mode.js
 */

const assert = require("assert");

const {
    ORDER_MODES,
    OWNER_PURCHASE_PAYMENT_METHODS,
    parseOwnerList,
    parseOrderMode,
    isOwnerEmail,
    canUseTestMode,
    isTestOrder,
    isOwnerPurchase,
    stripTestOrders,
    stripTestTopupOrders,
    stripNonOperationalOrders
} = require("../nexshop-backend/utils/orderMode");

const {
    GENESIS_HASH,
    computeEntryHash,
    verifyAuditChain,
    stableStringify
} = require("../nexshop-backend/utils/orderTestAudit");

console.log("===============================================================================");
console.log("  NEXSHOP REGTEST 36: MODE TEST ORDER & JEJAK AUDIT");
console.log("===============================================================================\n");

let passed = 0;
let total = 0;

function test(name, fn) {
    total++;
    try {
        fn();
        console.log("  [PASS] " + name);
        passed++;
    } catch (err) {
        console.error("  [FAIL] " + name);
        console.error("         " + err.message + "\n");
        process.exitCode = 1;
    }
}

async function testAsync(name, fn) {
    total++;
    try {
        await fn();
        console.log("  [PASS] " + name);
        passed++;
    } catch (err) {
        console.error("  [FAIL] " + name);
        console.error("         " + err.message + "\n");
        process.exitCode = 1;
    }
}

// -----------------------------------------------------------------------------
// A. GERBANG AKSES
// -----------------------------------------------------------------------------
process.env.NEXSHOP_OWNER_EMAILS = " Owner@NexShop.Cloud , second@nexshop.cloud ";

test("email pemilik cocok tanpa peduli besar-kecil huruf & spasi", () => {
    assert.strictEqual(isOwnerEmail("owner@nexshop.cloud"), true);
    assert.strictEqual(isOwnerEmail("  OWNER@nexshop.cloud "), true);
    assert.strictEqual(isOwnerEmail("second@nexshop.cloud"), true);
});

test("email di luar allowlist ditolak", () => {
    assert.strictEqual(isOwnerEmail("staff@nexshop.cloud"), false);
    assert.strictEqual(isOwnerEmail(""), false);
    assert.strictEqual(isOwnerEmail(null), false);
});

test("hanya role admin + email pemilik yang boleh test mode", () => {
    assert.strictEqual(canUseTestMode({ role: "admin", email: "owner@nexshop.cloud" }), true);
    assert.strictEqual(canUseTestMode({ role: "staff", email: "owner@nexshop.cloud" }), false);
    assert.strictEqual(canUseTestMode({ role: "user", email: "owner@nexshop.cloud" }), false);
    assert.strictEqual(canUseTestMode({ role: "admin", email: "oranglain@nexshop.cloud" }), false);
    assert.strictEqual(canUseTestMode({ role: "admin", email: "" }), false);
});

test("allowlist kosong mematikan fitur (fail closed)", () => {
    const saved = process.env.NEXSHOP_OWNER_EMAILS;
    process.env.NEXSHOP_OWNER_EMAILS = "";
    try {
        assert.strictEqual(canUseTestMode({ role: "admin", email: "owner@nexshop.cloud" }), false);
        assert.strictEqual(isOwnerEmail("owner@nexshop.cloud"), false);
    } finally {
        process.env.NEXSHOP_OWNER_EMAILS = saved;
    }
});

// -----------------------------------------------------------------------------
// A2. DAFTAR PEMILIK DARI DASHBOARD (konfigurasi runtime)
//
// Daftar pemilik bisa diisi lewat dashboard (tabel runtime_config) tanpa
// menyentuh .env. Nilai dari dashboard HARUS diperlakukan identik dengan
// nilai env, dan env tetap dipakai sebagai fallback.
// -----------------------------------------------------------------------------
test("daftar dari dashboard menggantikan env saat diisi", () => {
    const owners = ["bos@nexshop.cloud", "wakil@nexshop.cloud"];
    assert.strictEqual(canUseTestMode({ role: "admin", email: "bos@nexshop.cloud", owners }), true);
    assert.strictEqual(canUseTestMode({ role: "admin", email: "owner@nexshop.cloud", owners }), false, "email env tidak boleh ikut berlaku saat dashboard sudah diisi");
});

test("daftar dari dashboard menerima format string dipisah koma (seperti disimpan di DB)", () => {
    const owners = " Bos@NexShop.Cloud , wakil@nexshop.cloud ";
    assert.strictEqual(isOwnerEmail("bos@nexshop.cloud", owners), true);
    assert.strictEqual(isOwnerEmail("wakil@nexshop.cloud", owners), true);
    assert.strictEqual(isOwnerEmail("orang@nexshop.cloud", owners), false);
});

test("daftar dashboard kosong = fallback env (bukan mengizinkan semua)", () => {
    const owners = "";
    assert.strictEqual(canUseTestMode({ role: "admin", email: "owner@nexshop.cloud", owners }), false);
    assert.strictEqual(canUseTestMode({ role: "admin", email: "bos@nexshop.cloud", owners }), false);
});

test("parseOwnerList membersihkan spasi, huruf besar, dan entri kosong", () => {
    assert.deepStrictEqual(parseOwnerList(" A@x.com , ,B@Y.com,  "), ["a@x.com", "b@y.com"]);
    assert.deepStrictEqual(parseOwnerList(null), []);
    assert.deepStrictEqual(parseOwnerList(undefined), []);
});

// -----------------------------------------------------------------------------
// B. PARSER MODE
// -----------------------------------------------------------------------------
test("tanpa field / 'live' dianggap live (perilaku lama tidak berubah)", () => {
    assert.strictEqual(parseOrderMode(undefined), ORDER_MODES.LIVE);
    assert.strictEqual(parseOrderMode(null), ORDER_MODES.LIVE);
    assert.strictEqual(parseOrderMode(""), ORDER_MODES.LIVE);
    assert.strictEqual(parseOrderMode("live"), ORDER_MODES.LIVE);
    assert.strictEqual(parseOrderMode("LIVE"), ORDER_MODES.LIVE);
});

test("'test' dikenali", () => {
    assert.strictEqual(parseOrderMode("test"), ORDER_MODES.TEST);
    assert.strictEqual(parseOrderMode(" Test "), ORDER_MODES.TEST);
});

test("nilai tak dikenal dikembalikan null, bukan jatuh ke live", () => {
    assert.strictEqual(parseOrderMode("tes"), null);
    assert.strictEqual(parseOrderMode("anonim"), null);
    assert.strictEqual(parseOrderMode(1), null);
    assert.strictEqual(parseOrderMode("true"), null);
});

// -----------------------------------------------------------------------------
// C. PENYARING
// -----------------------------------------------------------------------------
test("isTestOrder hanya benar untuk order_mode = test", () => {
    assert.strictEqual(isTestOrder({ order_mode: "test" }), true);
    assert.strictEqual(isTestOrder({ order_mode: "TEST" }), true);
    assert.strictEqual(isTestOrder({ order_mode: "live" }), false);
    assert.strictEqual(isTestOrder({ order_mode: null }), false);
    assert.strictEqual(isTestOrder({}), false);
    assert.strictEqual(isTestOrder(null), false);
});

test("baris tanpa kolom order_mode dianggap live (kompatibel pra-migrasi)", () => {
    const rows = [{ id: "NX1" }, { id: "NX2", order_mode: "test" }, { id: "NX3", order_mode: "live" }];
    assert.deepStrictEqual(stripTestOrders(rows).map(r => r.id), ["NX1", "NX3"]);
});

test("stripTestOrders aman untuk input bukan array", () => {
    assert.deepStrictEqual(stripTestOrders(null), []);
    assert.deepStrictEqual(stripTestOrders(undefined), []);
});

test("stripTestTopupOrders menyaring baris topup_orders dengan aturan sama", () => {
    const rows = [
        { id: "TP1", order_mode: "live" },
        { id: "TP2", order_mode: "test" },
        { id: "TP3" },                       // pra-migrasi 036 => dianggap live
        { id: "TP4", order_mode: "TEST" }
    ];
    assert.deepStrictEqual(stripTestTopupOrders(rows).map(r => r.id), ["TP1", "TP3"]);
    assert.deepStrictEqual(stripTestTopupOrders(null), []);
});

// -----------------------------------------------------------------------------
// C2. PEMBELIAN INTERNAL PEMILIK (jalur "Saldo Deposit Tokcer")
//
// Endpoint POST /topup/direct-tokovoucher hanya bisa dipakai pemilik toko,
// jadi setiap baris payment_method "tokovoucher_deposit" PASTI belanja
// pemilik sendiri. Baris itu tidak boleh muncul di daftar Pesanan
// operasional / omzet / statistik / notifikasi, TAPI datanya tetap ada di
// database sebagai bukti rekonsiliasi saldo deposit TokoVoucher.
// -----------------------------------------------------------------------------
test("isOwnerPurchase hanya benar untuk tokovoucher_deposit", () => {
    assert.strictEqual(isOwnerPurchase({ payment_method: "tokovoucher_deposit" }), true);
    assert.strictEqual(isOwnerPurchase({ payment_method: " TOKOVOUCHER_DEPOSIT " }), true);
    assert.strictEqual(isOwnerPurchase({ payment_method: "tokovoucher_direct" }), false, "riwayat manual TokoVoucher bukan pembelian pemilik");
    assert.strictEqual(isOwnerPurchase({ payment_method: "qris" }), false);
    assert.strictEqual(isOwnerPurchase({ payment_method: "wallet" }), false);
    assert.strictEqual(isOwnerPurchase({ payment_method: null }), false);
    assert.strictEqual(isOwnerPurchase({}), false);
    assert.strictEqual(isOwnerPurchase(null), false);
});

test("stripNonOperationalOrders membuang test order DAN pembelian internal", () => {
    const rows = [
        { id: "A", payment_method: "qris" },
        { id: "B", payment_method: "tokovoucher_deposit" },   // pembelian pemilik
        { id: "C", payment_method: "tokovoucher_direct" },    // riwayat manual -> tetap tampil
        { id: "D", payment_method: "qris", order_mode: "test" },
        { id: "E", payment_method: "wallet", order_mode: "live" }
    ];
    assert.deepStrictEqual(stripNonOperationalOrders(rows).map(r => r.id), ["A", "C", "E"]);
    assert.deepStrictEqual(stripNonOperationalOrders(null), []);
    assert.deepStrictEqual(stripNonOperationalOrders(undefined), []);
});

test("pembelian internal pemilik tidak pernah muncul walau tanpa kolom order_mode", () => {
    // Deployment pra-migrasi 035/036: kolom order_mode belum ada, jadi
    // penyaring tidak boleh bergantung pada kolom itu untuk membuang
    // pembelian internal.
    const rows = [
        { id: "TPX", payment_method: "tokovoucher_deposit", status: "sukses" },
        { id: "TPY", payment_method: "qris", status: "sukses" }
    ];
    assert.deepStrictEqual(stripNonOperationalOrders(rows).map(r => r.id), ["TPY"]);
});

test("daftar pembelian internal tidak mengubah arti stripTestOrders biasa", () => {
    // stripTestOrders TIDAK boleh ikut membuang pembelian internal, karena
    // beberapa pemanggil memakainya untuk riwayat pemilik sendiri.
    const rows = [
        { id: "B", payment_method: "tokovoucher_deposit" },
        { id: "D", payment_method: "qris", order_mode: "test" }
    ];
    assert.deepStrictEqual(stripTestOrders(rows).map(r => r.id), ["B"]);
});

test("metode pembayaran internal terdaftar eksplisit (bukan cocok sebagian)", () => {
    assert.deepStrictEqual([...OWNER_PURCHASE_PAYMENT_METHODS], ["tokovoucher_deposit"]);
    // Nama yang mirip TIDAK boleh ikut terbawa.
    assert.strictEqual(isOwnerPurchase({ payment_method: "tokovoucher_deposit_extra" }), false);
    assert.strictEqual(isOwnerPurchase({ payment_method: "tokovoucher" }), false);
});

// -----------------------------------------------------------------------------
// D. HASH CHAIN
// -----------------------------------------------------------------------------
function buatRantai() {
    const entries = [];
    let prev = GENESIS_HASH;
    const actions = ["test_order_created", "test_order_mark_paid", "test_order_cancel"];
    actions.forEach((action, index) => {
        const entry = {
            id: index + 1,
            order_id: "NXTEST1",
            action,
            actor_user_id: 7,
            actor_email: "owner@nexshop.cloud",
            occurred_at: `2026-10-01T0${index}:00:00.000Z`,
            detail: { to_status: action.split("_").pop() },
            prev_hash: prev
        };
        entry.entry_hash = computeEntryHash(entry);
        prev = entry.entry_hash;
        entries.push(entry);
    });
    return entries;
}

test("rantai utuh dinyatakan valid", () => {
    const result = verifyAuditChain(buatRantai());
    assert.strictEqual(result.valid, true, JSON.stringify(result.issues));
    assert.strictEqual(result.checked, 3);
});

test("urutan baris terbalik tetap valid (diverifikasi ulang berdasarkan id)", () => {
    const reversed = buatRantai().reverse();
    assert.strictEqual(verifyAuditChain(reversed).valid, true);
});

test("mengubah isi baris memutus rantai", () => {
    const entries = buatRantai();
    entries[1].detail = { to_status: "dipalsukan" };
    const result = verifyAuditChain(entries);
    assert.strictEqual(result.valid, false);
    assert.ok(result.issues.some(i => i.code === "ENTRY_HASH_MISMATCH"));
});

test("menghapus baris tengah memutus rantai", () => {
    const entries = buatRantai();
    entries.splice(1, 1);
    const result = verifyAuditChain(entries);
    assert.strictEqual(result.valid, false);
    assert.ok(result.issues.some(i => i.code === "PREV_HASH_MISMATCH"));
});

test("mengganti entry_hash lama dengan hash karangan terdeteksi", () => {
    const entries = buatRantai();
    entries[2].prev_hash = "0".repeat(64);
    const result = verifyAuditChain(entries);
    assert.strictEqual(result.valid, false);
    assert.ok(result.issues.some(i => i.code === "PREV_HASH_MISMATCH"));
});

test("hash tidak berubah karena urutan kunci jsonb (stableStringify)", () => {
    const a = { b: 1, a: { d: [2, 3], c: "x" } };
    const b = { a: { c: "x", d: [2, 3] }, b: 1 };
    assert.strictEqual(stableStringify(a), stableStringify(b));
});

test("stableStringify menolak nilai yang tidak bisa direpresentasikan", () => {
    assert.throws(() => stableStringify({ a: undefined }), /tidak didukung/);
});

test("computeEntryHash deterministik", () => {
    const entry = buatRantai()[0];
    assert.strictEqual(computeEntryHash(entry), computeEntryHash({ ...entry }));
    assert.strictEqual(computeEntryHash(entry).length, 64);
});

// -----------------------------------------------------------------------------
// E. GERBANG MIDDLEWARE (nama field & jalur cepat)
// -----------------------------------------------------------------------------
// Supabase palsu: test di bawah TIDAK boleh sampai memanggilnya, kecuali
// pada kasus yang memang mengharuskan verifikasi identitas.
let supabaseQueries = 0;
const fakeSupabase = {
    from() {
        supabaseQueries++;
        return {
            select() { return this; },
            eq() { return this; },
            maybeSingle: async () => ({ data: null, error: null })
        };
    }
};

const middlewarePath = require.resolve("../nexshop-backend/middleware/ownerTestModeMiddleware");
const dbPath = require.resolve("../nexshop-backend/config/db");
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: fakeSupabase };
delete require.cache[middlewarePath];
const ownerTestModeGate = require(middlewarePath);

function jalankanGate(body, user) {
    return new Promise((resolve) => {
        const req = { body, user: user || null, ip: "127.0.0.1" };
        const res = {
            statusCode: 200,
            payload: null,
            status(code) { this.statusCode = code; return this; },
            json(payload) { this.payload = payload; resolve({ res: this, nextCalled: false }); return this; }
        };
        ownerTestModeGate(req, res, () => resolve({ res, nextCalled: true, req }));
    });
}

(async () => {
    await testAsync("checkout biasa (tanpa order_mode) lolos tanpa menyentuh database", async () => {
        const before = supabaseQueries;
        const result = await jalankanGate({ items: [], payment_method: "qris" }, { id: 1 });
        assert.strictEqual(result.nextCalled, true);
        assert.strictEqual(supabaseQueries, before, "gerbang tidak boleh query DB untuk checkout biasa");
    });

    await testAsync("order_mode: 'live' eksplisit juga lolos tanpa query", async () => {
        const before = supabaseQueries;
        const result = await jalankanGate({ order_mode: "live" }, { id: 1 });
        assert.strictEqual(result.nextCalled, true);
        assert.strictEqual(supabaseQueries, before);
    });

    await testAsync("order_mode tak dikenal ditolak 400 sebelum menyentuh database", async () => {
        const before = supabaseQueries;
        const result = await jalankanGate({ order_mode: "anonim" }, { id: 1 });
        assert.strictEqual(result.nextCalled, false);
        assert.strictEqual(result.res.statusCode, 400);
        assert.strictEqual(result.res.payload.code, "ORDER_MODE_INVALID");
        assert.strictEqual(supabaseQueries, before);
    });

    await testAsync("test mode tanpa login ditolak 401", async () => {
        const result = await jalankanGate({ order_mode: "test" }, null);
        assert.strictEqual(result.nextCalled, false);
        assert.strictEqual(result.res.statusCode, 401);
        assert.strictEqual(result.res.payload.code, "TEST_MODE_LOGIN_REQUIRED");
    });

    await testAsync("test mode dengan identitas tak dikenal ditolak 403 (fail closed)", async () => {
        const result = await jalankanGate({ order_mode: "test" }, { id: 1 });
        assert.strictEqual(result.nextCalled, false);
        assert.strictEqual(result.res.statusCode, 403);
        assert.strictEqual(result.res.payload.code, "TEST_MODE_FORBIDDEN");
        assert.ok(supabaseQueries > 0, "identitas harus diverifikasi ke database");
    });

    console.log("===============================================================================");
    console.log(`  HASIL: ${passed}/${total} test lulus`);
    console.log("===============================================================================");

    if (passed !== total) process.exitCode = 1;
})();
