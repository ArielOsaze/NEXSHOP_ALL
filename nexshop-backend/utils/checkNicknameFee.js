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
    tentukanPembayar,
    pesanSaldoKurang
};
