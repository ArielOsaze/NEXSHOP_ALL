"use strict";

const supabase = require("../config/db");
const { ORDER_MODES } = require("../utils/orderMode");

// ===========================================================
// PEMBACA MODE ORDER
//
// Semua pembacaan `orders.order_mode` melewati helper di file ini supaya
// deployment yang belum menjalankan migration 035 tidak ikut rusak:
// kalau kolomnya belum ada, query diulang tanpa kolom itu dan semua baris
// dianggap 'live' (perilaku lama). Setelah migration dijalankan, filter
// test order otomatis aktif.
//
// Kolom yang diminta saat `withMode = true` adalah kolom yang SAMA plus
// `order_mode` di belakangnya, jadi pemanggil tidak perlu mengubah daftar
// kolomnya — cukup menyusun dua variasi select.
// ===========================================================

function isMissingOrderModeColumn(error) {
    const code = String(error?.code || "");
    const message = String(error?.message || "");
    return ["42703", "PGRST204", "PGRST205"].includes(code) || /order_mode/i.test(message);
}

// buildQuery(withMode) harus mengembalikan query Supabase yang SUDAH
// lengkap (select + filter + order + range). Dipanggil dua kali hanya
// kalau percobaan pertama gagal karena kolom order_mode belum ada.
async function withOrderMode(buildQuery) {
    const first = await buildQuery(true);
    if (!first.error) return { data: first.data, error: null, modeColumn: true };

    if (!isMissingOrderModeColumn(first.error)) {
        return { data: first.data, error: first.error, modeColumn: true };
    }

    const fallback = await buildQuery(false);
    return { data: fallback.data, error: fallback.error, modeColumn: false };
}

// Baca mode satu order. Gagal baca / kolom belum ada => "live", supaya
// jalur normal tidak pernah diblokir oleh fitur test order.
//
// `table` bisa "orders" (default) atau "topup_orders" — dua jalur checkout
// NexShop punya tabel terpisah dan keduanya punya kolom order_mode sendiri.
async function readOrderMode(orderId, table = "orders") {
    const { data, error } = await withOrderMode((withMode) =>
        supabase
            .from(table)
            .select(withMode ? "order_mode" : "id")
            .eq("id", orderId)
            .maybeSingle()
    );

    if (error || !data) return ORDER_MODES.LIVE;
    return String(data.order_mode || ORDER_MODES.LIVE).toLowerCase();
}

module.exports = { withOrderMode, readOrderMode, isMissingOrderModeColumn };
