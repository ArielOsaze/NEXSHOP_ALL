"use strict";

// ===========================================================
// MODE PESANAN — "live" vs "test"
//
// Pesanan biasa (live) adalah transaksi nyata: lewat iPaymu, memicu
// notifikasi, masuk laporan penjualan, dan bisa dirating pembeli.
//
// Pesanan test HANYA boleh dibuat oleh pemilik toko (akun ber-role
// `admin` yang emailnya terdaftar sebagai pemilik). Tujuannya: menguji
// alur checkout/finalisasi tanpa mengotori data operasional — TANPA
// memanggil iPaymu, TANPA notifikasi ke siapapun, TIDAK masuk
// statistik/laporan/leaderboard/rating, dan TIDAK muncul di halaman
// publik. Pesanan test tetap punya JEJAK AUDIT (lihat
// services/orderAuditService.js) — itu syarat yang tidak bisa ditawar:
// "tidak mengganggu operasional" bukan berarti "tidak tercatat".
//
// Fungsi di file ini MURNI (tanpa database) supaya bisa diuji regtest.
// Daftar pemilik bisa diberikan lewat parameter `owners`; kalau tidak,
// dipakai fallback env NEXSHOP_OWNER_EMAILS (dipakai regtest & jalur
// yang belum sempat membaca konfigurasi runtime).
// ===========================================================

const ORDER_MODES = Object.freeze({ LIVE: "live", TEST: "test" });

// Ubah string "a@x.com, b@y.com" menjadi array email ternormalisasi.
// Dipakai baik oleh fallback env maupun nilai dari dashboard, supaya
// kedua sumber diperlakukan identik.
function parseOwnerList(value) {
    return String(value == null ? "" : value)
        .split(",")
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean);
}

// Daftar email pemilik dari env, dipisah koma. Kosong = fitur test order
// dimatikan sepenuhnya (fail closed).
function ownerAllowlist() {
    return parseOwnerList(process.env.NEXSHOP_OWNER_EMAILS);
}

// Terima undefined/null/"" sebagai "live" (perilaku checkout lama tidak
// berubah). Nilai tak dikenal mengembalikan null supaya pemanggil bisa
// menolak request, bukan diam-diam jatuh ke "live".
function parseOrderMode(value) {
    const raw = String(value == null ? "" : value).trim().toLowerCase();
    if (!raw || raw === ORDER_MODES.LIVE) return ORDER_MODES.LIVE;
    if (raw === ORDER_MODES.TEST) return ORDER_MODES.TEST;
    return null;
}

// `owners` boleh berupa array email atau string dipisah koma. undefined =
// pakai fallback env.
function isOwnerEmail(email, owners) {
    const normalized = String(email || "").trim().toLowerCase();
    if (!normalized) return false;
    const list = owners === undefined ? ownerAllowlist() : (Array.isArray(owners) ? owners : parseOwnerList(owners));
    return list.map((item) => String(item).trim().toLowerCase()).includes(normalized);
}

// `admin` di repo ini berarti Super Admin (lihat middleware/adminRoles.js).
// Staff TIDAK pernah boleh memakai mode test, dan pemilik wajib cocok
// emailnya — role saja tidak cukup.
function canUseTestMode({ role, email, owners }) {
    return role === "admin" && isOwnerEmail(email, owners);
}

function isTestOrder(row) {
    return !!row && String(row.order_mode || "").trim().toLowerCase() === ORDER_MODES.TEST;
}

// Dipakai untuk menyaring baris yang SUDAH terambil dari database.
// Lebih aman daripada filter di query untuk deployment yang belum
// menjalankan migration 035/036: kolom `order_mode` yang belum ada tidak
// membuat query error, hanya dianggap "live".
function stripTestOrders(rows) {
    return (Array.isArray(rows) ? rows : []).filter((row) => !isTestOrder(row));
}

// Sama seperti stripTestOrders, tetapi untuk baris `topup_orders`
// (jalur checkout kedua; kolom order_mode-nya dari migration 036).
function stripTestTopupOrders(rows) {
    return stripTestOrders(rows);
}

module.exports = {
    ORDER_MODES,
    parseOwnerList,
    ownerAllowlist,
    parseOrderMode,
    isOwnerEmail,
    canUseTestMode,
    isTestOrder,
    stripTestOrders,
    stripTestTopupOrders
};
