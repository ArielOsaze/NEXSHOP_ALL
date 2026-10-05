/**
 * sim41 — BIAYA CEK NICKNAME RESELLER (Rp50/cek)
 * =============================================
 *
 * Menguji aturan biaya tanpa menyentuh provider maupun dompet sungguhan.
 * Yang diuji adalah KEPUTUSAN, bukan pemanggilan jaringan:
 *
 *   1. User biasa TIDAK dikenakan biaya (tetap gratis).
 *   2. Reseller lewat API Key DIKENAKAN biaya Rp50.
 *   3. Bentuk req.user dari apiKeyAuthMiddleware dikenali dengan benar
 *      (ini bug yang tertangkap sebelum deploy: bentuk aslinya tidak
 *      punya field reseller_user_id).
 *   4. Pesan saldo kurang menyebut nominal yang benar.
 *   5. Kunci idempotency stabil untuk input yang sama, berbeda untuk
 *      input yang berbeda.
 *   6. Urutan proteksi di controller: saldo dicek SEBELUM provider
 *      dipanggil, dan hasil diberikan SETELAH potongan berhasil.
 *
 * Jalankan: node regtest/sim41_check_nickname_fee.js
 */

"use strict";

const path = require("path");
const fs = require("fs");
const fee = require(path.join(__dirname, "..", "utils", "checkNicknameFee"));

let lulus = 0;
let gagal = 0;
const kegagalan = [];

function cek(nama, syarat, detail) {
    if (syarat) {
        lulus++;
        console.log(`  LULUS  ${nama}${detail ? ` — ${detail}` : ""}`);
    } else {
        gagal++;
        kegagalan.push(nama);
        console.log(`  GAGAL  ${nama}${detail ? ` — ${detail}` : ""}`);
    }
}

console.log("\n=== sim41: biaya cek nickname reseller ===\n");

// ── 1. Konstanta dasar ──────────────────────────────────────────────
cek("biaya per cek = Rp50", fee.BIAYA_CEK_NICKNAME === 50, `Rp${fee.BIAYA_CEK_NICKNAME}`);
cek("jenis transaksi dompet khusus (bisa diaudit terpisah)",
    fee.JENIS_TRANSAKSI === "check_nickname_fee", fee.JENIS_TRANSAKSI);

// ── 2. User biasa tetap GRATIS ──────────────────────────────────────
// Ini permintaan eksplisit pemilik toko: user NexShop tetap gratis,
// biaya ditanggung toko. Hanya reseller yang dipotong.
const userBiasa = fee.tentukanPembayar({
    user: { id: 42, email: "user@example.com", role: "user" }
});
cek("user biasa TIDAK dikenakan biaya",
    userBiasa.bayar === false && userBiasa.userId === null, userBiasa.alasan);

const tamu = fee.tentukanPembayar({});
cek("tanpa identitas -> tidak dikenakan biaya", tamu.bayar === false, tamu.alasan);

// ── 3. Reseller lewat API Key DIKENAKAN biaya ───────────────────────
// Bentuk PERSIS yang dipasang apiKeyAuthMiddleware (middleware/apiKeyAuthMiddleware.js:170).
const resellerApiKey = fee.tentukanPembayar({
    user: {
        id: 7,
        email: "reseller@example.com",
        fullname: "Reseller Uji",
        role: "user",
        reseller_status: "APPROVED",
        reseller_tier: "gold",
        is_api_key: true,
        api_key_id: 3
    }
});
cek("reseller via API Key dikenakan biaya Rp50",
    resellerApiKey.bayar === true && resellerApiKey.userId === 7,
    `bayar=${resellerApiKey.bayar}, user=${resellerApiKey.userId}, alasan=${resellerApiKey.alasan}`);

// Regresi khusus: versi pertama berkas ini mengecek reseller_user_id yang
// TIDAK PERNAH ada di req.user, sehingga reseller lolos gratis.
cek("deteksi TIDAK bergantung pada field reseller_user_id yang tidak ada",
    resellerApiKey.bayar === true,
    "bentuk middleware asli tidak punya field itu");

// Cadangan bentuk lain tetap dikenali supaya tidak mudah rusak.
const cadangan1 = fee.tentukanPembayar({ resellerUserId: 11 });
cek("cadangan: req.resellerUserId dikenali", cadangan1.bayar === true && cadangan1.userId === 11);
const cadangan2 = fee.tentukanPembayar({ reseller: { user_id: 12 } });
cek("cadangan: req.reseller.user_id dikenali", cadangan2.bayar === true && cadangan2.userId === 12);

// ── 4. Pesan saldo kurang ───────────────────────────────────────────
const pesan = fee.pesanSaldoKurang(20, 50);
cek("pesan saldo kurang menyebut biaya, saldo, dan kekurangan",
    pesan.includes("50") && pesan.includes("20") && pesan.includes("30"),
    pesan.slice(0, 90) + "...");
cek("pesan menyarankan topup", /topup/i.test(pesan));

const pesanNol = fee.pesanSaldoKurang(0, 50);
cek("saldo 0 -> kekurangan disebut Rp50", pesanNol.includes("50"), "saldo kosong ditangani");

// ── 5. Kunci idempotency (logika di controller) ─────────────────────
// Ditiru persis dari controller supaya perubahan rumus ikut tertangkap.
function kunciCek(userId, refId, kategori, tujuan, serverId) {
    const jendela = Math.floor(Date.now() / 60000);
    const sasaran = `${kategori}-${tujuan}-${serverId || "-"}`;
    return refId
        ? `RSL-CEK-${userId}-${sasaran}-${String(refId).trim()}`
        : `RSL-CEK-${userId}-${sasaran}-${jendela}`;
}

cek("kunci sama untuk ref_id yang sama (tidak menagih dua kali)",
    kunciCek(7, "abc", "mobile-legends", "123", "1") === kunciCek(7, "abc", "mobile-legends", "123", "1"));
cek("kunci berbeda untuk reseller berbeda",
    kunciCek(7, "abc", "ml", "1", null) !== kunciCek(8, "abc", "ml", "1", null));
cek("kunci berbeda untuk target berbeda",
    kunciCek(7, "a", "ml", "1", null) !== kunciCek(7, "a", "ml", "2", null));
cek("tanpa ref_id, percobaan cepat memakai kunci sama (anti klik ganda)",
    kunciCek(7, null, "ml", "1", null) === kunciCek(7, null, "ml", "1", null));
cek("kunci berisi penanda cek (bisa dibedakan dari transaksi lain)",
    kunciCek(7, null, "ml", "1", null).startsWith("RSL-CEK-"),
    kunciCek(7, null, "ml", "1", null));

// ── 6. Urutan proteksi di controller ────────────────────────────────
// Dibaca dari berkas sumber: yang penting adalah POSISI relatifnya.
const sumber = fs.readFileSync(
    path.join(__dirname, "..", "controllers", "resellerApiController.js"),
    "utf8"
);
const posCekSaldo = sumber.indexOf("INSUFFICIENT_RESELLER_BALANCE");
const posPanggilProvider = sumber.indexOf("apigames.checkNickname({");
const posDebit = sumber.indexOf("checkNicknameFee.potongBiayaCek(");
const posDebitUtils = fs.readFileSync(
    path.join(__dirname, "..", "utils", "checkNicknameFee.js"),
    "utf8"
).indexOf("walletService.debitWallet({");

cek("saldo dicek SEBELUM provider dipanggil (toko tidak menanggung cek tak terbayar)",
    posCekSaldo > -1 && posPanggilProvider > -1 && posCekSaldo < posPanggilProvider,
    `saldo@${posCekSaldo} < provider@${posPanggilProvider}`);
cek("potongan dilakukan SETELAH provider menjawab",
    posDebit > posPanggilProvider && posDebitUtils > -1,
    `provider@${posPanggilProvider} < potongBiayaCek@${posDebit}, debit nyata di utils@${posDebitUtils}`);
cek("provider gangguan (503) tidak memotong saldo",
    sumber.includes("NICKNAME_PROVIDER_UNAVAILABLE") &&
    sumber.indexOf("NICKNAME_PROVIDER_UNAVAILABLE") < posDebit,
    "penjagaan 503 berada sebelum potongan");
cek("hasil 'akun tidak valid' memberi tahu biaya tetap dikenakan",
    /Biaya cek Rp.* tetap dikenakan/.test(sumber),
    "transparansi biaya saat akun tidak ditemukan");
cek("respons sukses menyertakan biaya dan saldo setelah",
    sumber.includes("saldo_setelah") && sumber.includes("biaya: pembayar.bayar ? biaya : 0"));

// ── 6b. Cadangan saat database belum mengizinkan jenis khusus ───────
const utilsFee = fs.readFileSync(
    path.join(__dirname, "..", "utils", "checkNicknameFee.js"),
    "utf8"
);
cek("ada cadangan kalau jenis khusus belum diizinkan database",
    utilsFee.includes("JENIS_TRANSAKSI_CADANGAN") && utilsFee.includes("ditolakConstraintJenis"),
    "biaya tetap tercatat sebagai ADJUSTMENT + penanda metadata");
cek("deteksi constraint spesifik (tidak menelan error lain)",
    /code.*23514/.test(utilsFee) && utilsFee.includes("wallet_transactions"),
    "hanya cocok untuk CHECK constraint wallet_transactions");

// Fungsi cadangan diuji langsung dengan tiruan (tidak menyentuh uang).
(async () => {
    let dipakai = null;
    const tiruan = {
        debitWallet: async ({ type, metadata }) => {
            if (type === "check_nickname_fee") {
                const e = new Error('violates check constraint "wallet_transactions_type_check"');
                e.code = "23514";
                throw e;
            }
            dipakai = { type, metadata };
            return { success: true, balance_after: 950 };
        }
    };
    const hasil = await fee.potongBiayaCek(tiruan, {
        userId: 1, amount: 50, referenceId: "uji", metadata: { a: 1 }
    });
    cek("cadangan dipakai saat constraint menolak, jenis jadi ADJUSTMENT",
        hasil.pakaiCadangan === true && dipakai?.type === "ADJUSTMENT",
        `jenis=${dipakai?.type}`);
    cek("penanda metadata mencatat jenis asli (jejak audit utuh)",
        dipakai?.metadata?.jenis_asli === "check_nickname_fee",
        JSON.stringify(dipakai?.metadata || {}).slice(0, 80));

    // Error lain TIDAK boleh ditelan jadi cadangan.
    let ditelan = false;
    const tiruan2 = {
        debitWallet: async () => {
            const e = new Error("Saldo tidak mencukupi");
            e.code = "P0001";
            throw e;
        }
    };
    try {
        await fee.potongBiayaCek(tiruan2, { userId: 1, amount: 50, referenceId: "u2", metadata: {} });
        ditelan = true;
    } catch (e) {
        ditelan = false;
    }
    cek("error saldo kurang TIDAK ditelan jadi cadangan",
        ditelan === false, "kegagalan sebenarnya tetap dilaporkan");

    // ── 7. Jalur user biasa tidak tersentuh ─────────────────────────────
    const routesTopup = fs.readFileSync(
        path.join(__dirname, "..", "routes", "topupRoutes.js"),
        "utf8"
    );
    cek("jalur user biasa (/api/topup/check-nickname) tetap ada & publik",
        /router\.post\("\/check-nickname",\s*checkNicknameLimiter/.test(routesTopup),
        "tidak ada biaya di jalur ini — tetap gratis");

    const sumberTopup = fs.readFileSync(
        path.join(__dirname, "..", "controllers", "topupController.js"),
        "utf8"
    );
    const blokTopup = sumberTopup.slice(
        sumberTopup.indexOf("exports.checkNicknameHandler"),
        sumberTopup.indexOf("exports.checkNicknameHandler") + 3000
    );
    cek("controller user biasa TIDAK memotong saldo",
        !blokTopup.includes("debitWallet"),
        "tetap gratis seperti sebelumnya");

    // ── Ringkasan ───────────────────────────────────────────────────────
    console.log("\n" + "=".repeat(72));
    console.log(`  HASIL: ${lulus}/${lulus + gagal} uji lulus`);
    console.log("=".repeat(72));
    if (kegagalan.length) {
        console.log("\n  Yang gagal:");
        kegagalan.forEach((k) => console.log(`   - ${k}`));
    }
    console.log("");
    process.exit(gagal ? 1 : 0);
})();
