/**
 * sim42 — UJI CONTROLLER BIAYA CEK NICKNAME (end-to-end dengan stub)
 * =================================================================
 *
 * sim41 menguji aturan biaya di utils. Berkas ini menguji CONTROLLER-nya
 * sungguhan: berkas yang benar-benar berjalan di produksi.
 *
 * Cara kerja: modul `walletService` dan `apigames` DIGANTI stub lewat
 * require.cache SEBELUM controller dimuat. Jadi:
 *   - tidak ada uang sungguhan yang berpindah,
 *   - tidak ada panggilan ke provider ApiGames,
 *   - tapi alur keputusan controller diuji apa adanya.
 *
 * Skenario yang diuji (semuanya penting untuk uang):
 *   1. Saldo 0 -> 402, provider TIDAK dipanggil (toko tidak menanggung biaya)
 *   2. Saldo cukup -> provider dipanggil, saldo dipotong TEPAT Rp50
 *   3. Provider gangguan (503) -> TIDAK ada potongan
 *   4. Akun tidak valid (422) -> TETAP dipotong (provider sudah dipanggil)
 *   5. Potongan gagal (saldo habis di tengah) -> hasil TIDAK diberikan
 *   6. User biasa -> tidak ada potongan sama sekali
 *   7. Hasil diberikan SETELAH potongan (bukan sebelumnya)
 *
 * Jalankan: node regtest/sim42_check_nickname_controller.js
 */

"use strict";

const path = require("path");

// ── Perekam jejak: urutan kejadian dicatat untuk membuktikan urutannya ──
const jejak = [];
const potongan = [];
let saldoUji = 1000;
let jawabanProvider = { available: true, is_valid: true, username: "PemainUji" };
let providerMelempar = false;
let debitMelempar = null;

// ── Stub walletService ──────────────────────────────────────────────
const jalurWallet = require.resolve(path.join(__dirname, "..", "services", "walletService"));
require.cache[jalurWallet] = {
    id: jalurWallet,
    filename: jalurWallet,
    loaded: true,
    exports: {
        getWalletBalance: async () => {
            jejak.push("baca_saldo");
            return saldoUji;
        },
        debitWallet: async ({ userId, type, amount, referenceId, metadata }) => {
            jejak.push("potong_saldo");
            if (debitMelempar) throw debitMelempar;
            potongan.push({ userId, type, amount, referenceId, metadata });
            saldoUji -= amount;
            return { success: true, balance_after: saldoUji };
        },
        getOrCreateWallet: async () => ({ id: 1, balance: saldoUji }),
        creditWallet: async () => ({}),
        refundWallet: async () => ({}),
        getWalletMutations: async () => [],
        WalletNotSetupError: class extends Error {},
        WALLET_NOT_SETUP_CODE: "WALLET_NOT_SETUP",
        isWalletMissing: () => false
    }
};

// ── Stub apigames ───────────────────────────────────────────────────
const jalurApigames = require.resolve(path.join(__dirname, "..", "config", "apigames"));
require.cache[jalurApigames] = {
    id: jalurApigames,
    filename: jalurApigames,
    loaded: true,
    exports: {
        checkNickname: async () => {
            jejak.push("panggil_provider");
            if (providerMelempar) throw new Error("provider meledak");
            return jawabanProvider;
        }
    }
};

// Stub lain yang dibutuhkan controller saat dimuat
["services/resellerWebhookService", "config/telegram"].forEach((rel) => {
    const j = require.resolve(path.join(__dirname, "..", rel));
    require.cache[j] = {
        id: j, filename: j, loaded: true,
        exports: {
            dispatchResellerWebhook: async () => ({}),
            sendTelegramNotification: async () => ({})
        }
    };
});

const controller = require(path.join(__dirname, "..", "controllers", "resellerApiController"));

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

/** Jalankan controller dengan req/res tiruan; kembalikan hasilnya. */
async function jalankan({ body, user }) {
    jejak.length = 0;
    potongan.length = 0;
    let hasil = null;
    const req = { body, user };
    const res = {
        statusCode: 200,
        status(kode) { this.statusCode = kode; return this; },
        json(data) { hasil = { kode: this.statusCode, data }; return this; }
    };
    await controller.checkNickname(req, res);
    return { hasil, jejak: [...jejak], potongan: [...potongan] };
}

// Bentuk req.user PERSIS dari apiKeyAuthMiddleware
const RESELLER = {
    user: {
        id: 42, email: "reseller@uji.test", role: "user",
        reseller_status: "approved", reseller_tier: "silver",
        is_api_key: true, api_key_id: 9
    }
};
const USER_BIASA = { user: { id: 7, email: "user@uji.test", role: "user" } };
const BODY = { kode_game: "mobile-legends", user_id: "12345678", zone_id: "2123" };

(async () => {
    console.log("\n=== sim42: controller biaya cek nickname ===\n");

    // ── 1. Saldo 0 -> ditolak, provider TIDAK dipanggil ─────────────
    saldoUji = 0;
    jawabanProvider = { available: true, is_valid: true, username: "X" };
    debitMelempar = null;
    let r = await jalankan({ body: BODY, ...RESELLER });
    cek("saldo 0 -> 402 (bukan 500)", r.hasil.kode === 402, `kode=${r.hasil.kode}`);
    cek("saldo 0 -> pesan menyebut topup",
        /topup/i.test(r.hasil.data.message || ""),
        (r.hasil.data.message || "").slice(0, 70));
    cek("saldo 0 -> provider TIDAK dipanggil (toko tidak menanggung biaya)",
        !r.jejak.includes("panggil_provider"), r.jejak.join(" -> "));
    cek("saldo 0 -> tidak ada potongan", r.potongan.length === 0);
    cek("saldo 0 -> data menyebut biaya & kekurangan",
        r.hasil.data.data?.biaya_per_cek === 50 && r.hasil.data.data?.kurang === 50,
        JSON.stringify(r.hasil.data.data));

    // ── 2. Saldo cukup -> provider dipanggil, dipotong Rp50 ─────────
    saldoUji = 1000;
    jawabanProvider = { available: true, is_valid: true, username: "PemainUji" };
    r = await jalankan({ body: BODY, ...RESELLER });
    cek("saldo cukup -> sukses 200", r.hasil.kode === 200 && r.hasil.data.success === true,
        `kode=${r.hasil.kode}`);
    cek("saldo cukup -> provider dipanggil", r.jejak.includes("panggil_provider"));
    cek("saldo cukup -> dipotong TEPAT Rp50",
        r.potongan.length === 1 && r.potongan[0].amount === 50,
        r.potongan.map((p) => `Rp${p.amount}`).join(","));
    cek("jenis transaksi dompet = check_nickname_fee",
        r.potongan[0]?.type === "check_nickname_fee", r.potongan[0]?.type);
    cek("URUTAN: provider dipanggil SEBELUM potongan",
        r.jejak.indexOf("panggil_provider") < r.jejak.indexOf("potong_saldo"),
        r.jejak.join(" -> "));
    cek("username diteruskan ke pemanggil",
        r.hasil.data.data?.username === "PemainUji", r.hasil.data.data?.username);
    cek("respons menyebut biaya & saldo setelah",
        r.hasil.data.data?.biaya === 50 && typeof r.hasil.data.data?.saldo_setelah === "number",
        `biaya=${r.hasil.data.data?.biaya} saldo=${r.hasil.data.data?.saldo_setelah}`);

    // ── 3. Provider gangguan -> TIDAK dipotong ──────────────────────
    saldoUji = 1000;
    jawabanProvider = { available: true, reason: "provider_unavailable" };
    r = await jalankan({ body: BODY, ...RESELLER });
    cek("provider gangguan -> 503", r.hasil.kode === 503, `kode=${r.hasil.kode}`);
    cek("provider gangguan -> TIDAK ada potongan (reseller tidak dirugikan)",
        r.potongan.length === 0, r.jejak.join(" -> "));
    cek("provider gangguan -> saldo tidak berubah", saldoUji === 1000, `Rp${saldoUji}`);

    // ── 4. Akun tidak valid -> TETAP dipotong ──────────────────────
    saldoUji = 1000;
    jawabanProvider = { available: true, is_valid: false };
    r = await jalankan({ body: BODY, ...RESELLER });
    cek("akun tidak valid -> 422", r.hasil.kode === 422, `kode=${r.hasil.kode}`);
    cek("akun tidak valid -> TETAP dipotong Rp50 (provider sudah dipanggil)",
        r.potongan.length === 1 && r.potongan[0].amount === 50,
        r.potongan.map((p) => `Rp${p.amount}`).join(","));
    cek("akun tidak valid -> pesan memberi tahu biaya tetap dikenakan",
        /tetap dikenakan/i.test(r.hasil.data.message || ""),
        (r.hasil.data.message || "").slice(0, 80));

    // ── 5. Potongan gagal -> hasil TIDAK diberikan ─────────────────
    saldoUji = 1000;
    jawabanProvider = { available: true, is_valid: true, username: "PemainUji" };
    debitMelempar = Object.assign(new Error("Saldo tidak mencukupi"), { code: "INSUFFICIENT" });
    r = await jalankan({ body: BODY, ...RESELLER });
    cek("potongan gagal -> permintaan ditolak (tidak ada pemakaian gratis)",
        r.hasil.kode === 402 && r.hasil.data.success === false, `kode=${r.hasil.kode}`);
    cek("potongan gagal -> username TIDAK diberikan",
        !r.hasil.data.data || r.hasil.data.data.username === undefined,
        "hasil tidak bocor");
    debitMelempar = null;

    // ── 6. User biasa -> tidak ada potongan ────────────────────────
    saldoUji = 1000;
    jawabanProvider = { available: true, is_valid: true, username: "PemainBiasa" };
    r = await jalankan({ body: BODY, ...USER_BIASA });
    cek("user biasa -> sukses", r.hasil.kode === 200, `kode=${r.hasil.kode}`);
    cek("user biasa -> TIDAK ada potongan (tetap gratis)",
        r.potongan.length === 0 && saldoUji === 1000, `saldo tetap Rp${saldoUji}`);
    cek("user biasa -> biaya dilaporkan 0",
        r.hasil.data.data?.biaya === 0, `biaya=${r.hasil.data.data?.biaya}`);

    // ── 7. Idempotency: kunci memuat sasaran cek ───────────────────
    saldoUji = 1000;
    r = await jalankan({ body: BODY, ...RESELLER });
    const kunci1 = r.potongan[0]?.referenceId;
    saldoUji = 1000;
    r = await jalankan({
        body: { ...BODY, user_id: "99999999" },
        ...RESELLER
    });
    const kunci2 = r.potongan[0]?.referenceId;
    cek("target berbeda -> kunci berbeda (tidak bisa lolos gratis)",
        kunci1 !== kunci2, `${kunci1} vs ${kunci2}`);
    cek("kunci memuat penanda reseller + sasaran",
        /^RSL-CEK-42-mobile-legends-/.test(kunci1 || ""), kunci1);

    saldoUji = 1000;
    r = await jalankan({ body: { ...BODY, ref_id: "abc" }, ...RESELLER });
    const kunciRef = r.potongan[0]?.referenceId;
    cek("ref_id dipakai tapi sasaran tetap ikut (anti celah)",
        kunciRef.includes("mobile-legends") && kunciRef.endsWith("abc"), kunciRef);

    // ── Ringkasan ──────────────────────────────────────────────────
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
