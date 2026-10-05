/**
 * BIAYA CEK NICKNAME UNTUK RESELLER
 * ==================================
 *
 * LATAR BELAKANG
 * --------------
 * Cek ID/nickname akun game (Mobile Legends, Free Fire) memanggil API
 * ApiGames. Setiap panggilan memotong saldo ApiGames milik toko, jadi
 * selama ini fitur itu gratis untuk semua orang dan biayanya ditanggung
 * toko sepenuhnya.
 *
 * Mulai sekarang:
 *   - USER BIASA NexShop  -> TETAP GRATIS. Biaya ditanggung toko.
 *     (jalur ini lewat /api/topup/check-nickname, TIDAK lewat berkas ini)
 *   - RESELLER            -> Rp50 per cek, dipotong dari saldo deposit
 *                            reseller. Ini masuk akal karena reseller
 *                            memakai endpoint Open API ini dari sistem
 *                            mereka sendiri, sering dalam jumlah besar,
 *                            dan mereka memang punya saldo deposit.
 *
 * PENTING — SIAPA YANG DIKENAKAN BIAYA
 * ------------------------------------
 * Seluruh route /api/v1/reseller/* HANYA bisa dicapai dengan API Key
 * reseller yang sudah APPROVED (lihat apiKeyAuthMiddleware). Jadi setiap
 * request yang sampai ke controller ini PASTI dari reseller, dan
 * req.user.id adalah user_id reseller tersebut.
 *
 * Middleware memasang bentuk ini:
 *     req.user = {
 *         id, email, fullname, role,
 *         reseller_status, reseller_tier,
 *         is_api_key: true, api_key_id
 *     }
 *
 * Perhatikan: TIDAK ada field reseller_user_id / resellerUserId. Versi
 * pertama berkas ini mengecek field itu, sehingga deteksinya gagal dan
 * reseller malah lolos gratis — bug yang tertangkap sebelum deploy.
 * Deteksi sekarang berpatokan pada bentuk yang BENAR-BENAR dipasang
 * middleware, dan tetap menerima beberapa bentuk lain sebagai cadangan
 * supaya tidak mudah rusak kalau middleware berubah.
 */

"use strict";

const BIAYA_CEK_NICKNAME = 50; // rupiah per panggilan

// Jenis transaksi untuk pembukuan dompet. Dipakai agar mutasi bisa
// difilter dan diaudit terpisah dari transaksi lain.
const JENIS_TRANSAKSI = "check_nickname_fee";

// Jenis cadangan kalau database BELUM mengizinkan JENIS_TRANSAKSI.
//
// Tabel wallet_transactions.type dibatasi CHECK constraint yang hanya
// mengizinkan 8 nilai lama (migrasi 011), sehingga 'check_nickname_fee'
// ditolak dengan 23514 sampai migrasi 038 dijalankan. Daripada fitur ini
// mati total menunggu migrasi, biaya dicatat sebagai 'ADJUSTMENT' dengan
// penanda di metadata — jejak auditnya tetap utuh dan bisa dibedakan.
//
// Setelah migrasi 038 dijalankan, jenis khusus otomatis dipakai kembali.
const JENIS_TRANSAKSI_CADANGAN = "ADJUSTMENT";

/**
 * Deteksi kegagalan karena CHECK constraint menolak jenis transaksi.
 *
 * Sengaja spesifik pada constraint wallet_transactions supaya kegagalan
 * lain (mis. saldo tidak mencukupi) tidak ikut ditelan.
 */
function ditolakConstraintJenis(err) {
    if (!err) return false;
    const pesan = String(err.message || "").toLowerCase();
    return (
        String(err.code) === "23514" &&
        pesan.includes("wallet_transactions") &&
        pesan.includes("type")
    );
}

/**
 * Potong biaya cek nickname dari saldo, dengan cadangan kalau jenis
 * transaksi khusus belum diizinkan database.
 *
 * Ditaruh di sini supaya controller tetap ringkas dan logika ini bisa
 * diuji terpisah. `walletService` diterima sebagai argumen (bukan
 * di-require langsung) supaya pengujian bisa menyuntikkan tiruan tanpa
 * menyentuh uang sungguhan.
 *
 * @returns {{hasil: object, jenisDipakai: string, pakaiCadangan: boolean}}
 */
async function potongBiayaCek(walletService, { userId, amount, referenceId, metadata }) {
    const dasar = {
        userId,
        amount,
        referenceId,
        description: `Biaya cek ID (${amount >= 0 ? "Rp" + amount : ""})`.trim(),
        metadata
    };

    try {
        const hasil = await walletService.debitWallet({
            ...dasar,
            type: JENIS_TRANSAKSI
        });
        return { hasil, jenisDipakai: JENIS_TRANSAKSI, pakaiCadangan: false };
    } catch (err) {
        if (!ditolakConstraintJenis(err)) throw err;

        // Database belum mengizinkan jenis khusus -> catat sebagai
        // ADJUSTMENT tapi tetap tandai asalnya di metadata supaya bisa
        // diaudit dan dipisahkan dari penyesuaian saldo manual admin.
        console.warn(
            "[checkNicknameFee] Database belum mengizinkan jenis '" + JENIS_TRANSAKSI + "'",
            "— memakai '" + JENIS_TRANSAKSI_CADANGAN + "' dengan penanda metadata.",
            "Jalankan migrasi 038 untuk memakai jenis khusus."
        );
        const hasil = await walletService.debitWallet({
            ...dasar,
            type: JENIS_TRANSAKSI_CADANGAN,
            metadata: {
                ...metadata,
                jenis_asli: JENIS_TRANSAKSI,
                alasan_cadangan: "jenis khusus belum diizinkan database (migrasi 038 belum jalan)"
            }
        });
        return { hasil, jenisDipakai: JENIS_TRANSAKSI_CADANGAN, pakaiCadangan: true };
    }
}

/**
 * Apakah pemanggil ini reseller yang harus membayar?
 *
 * User biasa memakai endpoint lain (/api/topup/check-nickname) dan tetap
 * gratis. Fungsi ini hanya dipakai oleh controller reseller.
 *
 * @param {object} req request Express
 * @returns {{bayar: boolean, userId: number|null, alasan: string}}
 */
function tentukanPembayar(req) {
    const u = (req && req.user) || null;

    // Bentuk utama: yang dipasang apiKeyAuthMiddleware. is_api_key true
    // menandakan request datang lewat API Key reseller.
    if (u && u.id && (u.is_api_key || u.reseller_status || u.reseller_tier)) {
        return { bayar: true, userId: Number(u.id), alasan: "reseller_api_key" };
    }

    // Cadangan 1: bentuk yang mungkin dipasang middleware lain.
    const cadangan = (req && (req.resellerUserId || (req.reseller && req.reseller.user_id))) || null;
    if (cadangan) {
        return { bayar: true, userId: Number(cadangan), alasan: "reseller_middleware" };
    }

    // Cadangan 2: kalau ada user login tapi bukan reseller (mis. dipakai
    // ulang dari jalur portal), tetap gratis — biaya ditanggung toko.
    return { bayar: false, userId: null, alasan: "bukan_reseller" };
}

/**
 * Pesan penolakan saat saldo tidak cukup. Menyebut nominal yang kurang
 * supaya reseller tahu persis berapa yang harus ditambahkan.
 */
function pesanSaldoKurang(saldo, biaya = BIAYA_CEK_NICKNAME) {
    const kurang = Math.max(0, biaya - Number(saldo || 0));
    return `Saldo deposit tidak cukup untuk cek ID. Biaya Rp${biaya.toLocaleString("id-ID")} per cek, saldo kamu Rp${Number(saldo || 0).toLocaleString("id-ID")} — kurang Rp${kurang.toLocaleString("id-ID")}. Silakan topup dulu.`;
}

module.exports = {
    BIAYA_CEK_NICKNAME,
    JENIS_TRANSAKSI,
    JENIS_TRANSAKSI_CADANGAN,
    tentukanPembayar,
    pesanSaldoKurang,
    ditolakConstraintJenis,
    potongBiayaCek
};
