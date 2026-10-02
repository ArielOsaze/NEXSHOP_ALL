/**
 * REGTEST 37: KEBIJAKAN KEGAGALAN TOPUP SUPPLIER
 *
 * Menjaga pemisahan antara dua jenis kegagalan TokoVoucher yang akibatnya
 * sangat berbeda:
 *
 *  A. Gagal SEMENTARA (cut off, produk gangguan, gagal dari biller) —
 *     hampir selalu berhasil kalau dicoba lagi. Contoh nyata: jendela cut
 *     off DANA sekitar 23:00-00:30 WIB.
 *  B. Gagal PERMANEN (nomor salah, region lock, saldo kurang) — mencoba
 *     ulang tidak menolong; pelanggan butuh pemberitahuan + refund.
 *
 * Pesan uji diambil dari pesan gagal ASLI yang benar-benar tersimpan di
 * tabel topup_orders, bukan karangan — supaya kalau supplier mengubah
 * kata-katanya, regtest ini ikut gagal dan kita tahu lebih awal.
 *
 * Tidak butuh jaringan maupun database.
 * Jalankan: node regtest/sim37_topup_failure_policy.js
 */

const assert = require("assert");

const {
    FAILURE_KIND,
    RETRY_MARKER,
    MAX_TRANSIENT_ATTEMPTS,
    classifyTopupFailure,
    isTransientFailure,
    isPermanentFailure,
    retryDelayMs,
    shouldRetry,
    buildRetryMessage,
    isRetryPending,
    parseRetryAttempt
} = require("../nexshop-backend/utils/topupFailurePolicy");

console.log("===============================================================================");
console.log("  NEXSHOP REGTEST 37: KEBIJAKAN KEGAGALAN TOPUP SUPPLIER");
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

// -----------------------------------------------------------------------------
// A. PESAN ASLI DARI DATABASE — gagal SEMENTARA
// -----------------------------------------------------------------------------
const PESAN_SEMENTARA = [
    ["DANA 1 juta saat cut off", "TRXID:T261003EHZC000063. REFID:TPA887F1AA51449AB418423C1D. GAGAL, Sedang Proses Cut Off, Silahkan Coba kembali di jam 00:30. HRG:1000550. SALDO:6623041. KP:dana-1000000.085184808606 TGL:2026-10-03 00:10"],
    ["Dana Bank 1 juta produk gangguan", "TRXID:T261003VJYK000069. REFID:TPD8DFC3439F35B8992779AE2B. GAGAL,  Produk sedang gangguan. HRG:1000130. SALDO:6623041. KP:DANABANK1000.085184808606 TGL:2026-10-03 00:11:47"],
    ["Dana Bank 600rb produk gangguan", "TRXID:T261002FLOA029073. REFID:TPFF5E5B1CE6F5C0EFC3B9610B. GAGAL,  Produk sedang gangguan. HRG:600130. SALDO:5622911. KP:DANABANK600.085812363380 TGL:2026-10-02 23:58:36"],
    ["GOPAY cut off", "TRXID:T260928XXXX. GAGAL, Sedang proses Cut Off. HRG:35940. SALDO:5273377. KP:GOPAY35"],
    ["DANA500 gagal dari biller", "TRXID:T260927XXXX. GAGAL, Gagal dari biller. HRG:500409. SALDO:10228917. KP:DANA500"],
    ["DANA500 gagal dari biller (ulang)", "GAGAL, Gagal dari biller. HRG:500409. SALDO:13171690. KP:DANA500.0877494553"]
];

test("pesan cut off / produk gangguan / biller dianggap SEMENTARA", () => {
    for (const [label, pesan] of PESAN_SEMENTARA) {
        const hasil = classifyTopupFailure(pesan);
        assert.strictEqual(
            hasil.kind,
            FAILURE_KIND.TRANSIENT,
            `${label} seharusnya SEMENTARA, dapat ${hasil.kind} (cocok: ${hasil.matched})`
        );
    }
});

// -----------------------------------------------------------------------------
// A2. PESAN ASLI DARI DATABASE — gagal PERMANEN
// -----------------------------------------------------------------------------
const PESAN_PERMANEN = [
    ["DANA10 nomor salah", "GAGAL, Periksa nomor tujuan anda. HRG:10209. SALDO:8752926. KP:DANA10.08571"],
    ["GOPAY100 nomor salah", "GAGAL, Nomor tujuan salah. HRG:100940. SALDO:7872054. KP:GOPAY100.085292959"],
    ["MLBB region lock", "TRXID:T260831BBHP035549. REFID:TP2B0E067AABE9145C7F543F0C. GAGAL, Account Issues: Region Lock. HRG:21217. SALDO:3068741."],
    ["TFBANK nominal kosong", "GAGAL, AMOUNT CANNOT BE EMPTY. HRG:2000. SALDO:13171690. KP:TFBANK.0370090"]
];

test("pesan nomor salah / region lock / nominal kosong dianggap PERMANEN", () => {
    for (const [label, pesan] of PESAN_PERMANEN) {
        const hasil = classifyTopupFailure(pesan);
        assert.strictEqual(
            hasil.kind,
            FAILURE_KIND.PERMANENT,
            `${label} seharusnya PERMANEN, dapat ${hasil.kind} (cocok: ${hasil.matched})`
        );
    }
});

test("region lock menang atas kata 'gagal' (permanen dicek lebih dulu)", () => {
    const hasil = classifyTopupFailure("GAGAL, Account Issues: Region Lock");
    assert.strictEqual(hasil.kind, FAILURE_KIND.PERMANENT);
});

// -----------------------------------------------------------------------------
// B. PERILAKU AMAN UNTUK KASUS TAK DIKENALI
// -----------------------------------------------------------------------------
test("pesan kosong dianggap SEMENTARA (jangan langsung menyerah)", () => {
    assert.strictEqual(classifyTopupFailure("").kind, FAILURE_KIND.TRANSIENT);
    assert.strictEqual(classifyTopupFailure(null).kind, FAILURE_KIND.TRANSIENT);
    assert.strictEqual(classifyTopupFailure(undefined).kind, FAILURE_KIND.TRANSIENT);
});

test("pesan tak dikenal dianggap SEMENTARA, bukan permanen", () => {
    const hasil = classifyTopupFailure("Gagal Diproses");
    assert.strictEqual(hasil.kind, FAILURE_KIND.TRANSIENT);
    assert.strictEqual(hasil.matched, null);
});

test("pencocokan tidak peduli besar-kecil huruf", () => {
    assert.strictEqual(isPermanentFailure("NOMOR TUJUAN SALAH"), true);
    assert.strictEqual(isTransientFailure("CUT OFF"), true);
});

test("isTransientFailure & isPermanentFailure saling melengkapi", () => {
    const contoh = ["Cut Off", "Nomor tujuan salah", "Produk sedang gangguan", "", "halo"];
    for (const pesan of contoh) {
        assert.notStrictEqual(
            isTransientFailure(pesan),
            isPermanentFailure(pesan),
            `"${pesan}" harus tepat satu jenis`
        );
    }
});

// -----------------------------------------------------------------------------
// C. JADWAL PERCOBAAN ULANG
// -----------------------------------------------------------------------------
test("jeda percobaan ulang naik bertingkat lalu mentok di 1 jam", () => {
    assert.strictEqual(retryDelayMs(1), 5 * 60 * 1000);
    assert.strictEqual(retryDelayMs(2), 15 * 60 * 1000);
    assert.strictEqual(retryDelayMs(3), 30 * 60 * 1000);
    assert.strictEqual(retryDelayMs(4), 60 * 60 * 1000);
    assert.strictEqual(retryDelayMs(99), 60 * 60 * 1000);
});

test("retryDelayMs aman untuk input aneh", () => {
    assert.strictEqual(retryDelayMs(0), 5 * 60 * 1000);
    assert.strictEqual(retryDelayMs(-5), 5 * 60 * 1000);
    assert.strictEqual(retryDelayMs("2"), 15 * 60 * 1000);
    assert.strictEqual(retryDelayMs(null), 5 * 60 * 1000);
});

test("percobaan ulang dibatasi supaya tidak menagih supplier selamanya", () => {
    assert.strictEqual(shouldRetry(0), true);
    assert.strictEqual(shouldRetry(MAX_TRANSIENT_ATTEMPTS - 1), true);
    assert.strictEqual(shouldRetry(MAX_TRANSIENT_ATTEMPTS), false);
    assert.strictEqual(shouldRetry(MAX_TRANSIENT_ATTEMPTS + 5), false);
});

// -----------------------------------------------------------------------------
// D. PENANDA ANTREAN RETRY
//
// Poller status biasa HARUS bisa mengenali order yang sedang menunggu
// percobaan ulang, supaya tidak menganggapnya "trx tidak ditemukan" lalu
// menandainya gagal permanen — itu justru membatalkan retry yang berjalan.
// -----------------------------------------------------------------------------
test("pesan retry bisa dikenali kembali dari kolom tv_message", () => {
    const pesan = buildRetryMessage(3, "Sedang Proses Cut Off");
    assert.strictEqual(isRetryPending(pesan), true);
    assert.strictEqual(parseRetryAttempt(pesan), 3);
    assert.ok(pesan.includes("Cut Off"), "pesan asli supplier harus tetap terbaca");
});

test("pesan gagal biasa TIDAK dianggap sedang menunggu retry", () => {
    assert.strictEqual(isRetryPending("GAGAL, Sedang Proses Cut Off"), false);
    assert.strictEqual(isRetryPending(""), false);
    assert.strictEqual(isRetryPending(null), false);
    assert.strictEqual(isRetryPending(undefined), false);
});

test("parseRetryAttempt aman untuk pesan tanpa nomor percobaan", () => {
    assert.strictEqual(parseRetryAttempt("GAGAL, cut off"), 0);
    assert.strictEqual(parseRetryAttempt(RETRY_MARKER), 0);
    assert.strictEqual(parseRetryAttempt(null), 0);
});

test("penanda retry tidak bentrok dengan pesan supplier biasa", () => {
    assert.strictEqual(RETRY_MARKER, "__RETRY_PENDING__");
    assert.strictEqual(isRetryPending("Produk sedang gangguan"), false);
});

console.log("===============================================================================");
console.log(`  HASIL: ${passed}/${total} test lulus`);
console.log("===============================================================================");

if (passed !== total) process.exitCode = 1;
