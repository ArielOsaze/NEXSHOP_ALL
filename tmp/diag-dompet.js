/**
 * DIAGNOSA: kenapa creditWallet/debitWallet gagal?
 *
 * Ditemukan: services/walletService.js:394 menulis users.balance, dan
 * migrasi 011 juga menulis users.balance ("backward compatibility"),
 * TAPI tidak ada satu pun migrasi yang MEMBUAT kolom itu. Kalau kolomnya
 * tidak ada, seluruh operasi saldo gagal -> reseller tidak bisa topup,
 * dan biaya cek ID Rp50 tidak akan pernah bisa dibayar.
 *
 * Berkas ini memeriksa berlapis:
 *   1. Apakah kolom users.balance benar-benar ada?
 *   2. Apakah RPC credit_wallet_atomic/debit_wallet_atomic bisa dipanggil?
 *   3. Kalau RPC gagal, apa pesan persisnya?
 *
 * Tidak mengubah apa pun kecuali satu penulisan uji yang langsung
 * dikembalikan.
 */
"use strict";

const supabase = require("./config/db");

(async () => {
    // ── 1. Apakah kolom users.balance ada? ──────────────────────────
    const { error: e1 } = await supabase.from("users").select("balance").limit(1);
    if (e1) {
        console.log("  users.balance: TIDAK ADA ->", e1.message.slice(0, 90));
        console.log("    kode:", e1.code);
    } else {
        console.log("  users.balance: ADA");
    }

    // ── 2. Coba RPC credit_wallet_atomic langsung (nominal 1 rupiah) ──
    const ref = `DIAG-${Date.now()}`;
    const { data: d2, error: e2 } = await supabase.rpc("credit_wallet_atomic", {
        p_user_id: 42,
        p_type: "DIAGNOSTIC",
        p_amount: 1,
        p_reference_id: ref,
        p_external_trx_id: null,
        p_description: "diagnosa",
        p_metadata: {}
    });
    if (e2) {
        console.log("  RPC credit_wallet_atomic: GAGAL ->", e2.message.slice(0, 110));
        console.log("    kode:", e2.code);
    } else {
        console.log("  RPC credit_wallet_atomic: BERHASIL, saldo jadi", d2?.balance_after);
        // Kembalikan
        const { error: e3 } = await supabase.rpc("debit_wallet_atomic", {
            p_user_id: 42,
            p_type: "DIAGNOSTIC_REVERSAL",
            p_amount: 1,
            p_reference_id: ref + "-BALIK",
            p_external_trx_id: null,
            p_description: "pengembalian diagnosa",
            p_metadata: {}
        });
        console.log("    pengembalian:", e3 ? "GAGAL " + e3.message.slice(0, 70) : "OK");
    }

    // ── 3. Berapa baris ledger yang tertulis? (kalau ada sisa, bersihkan) ──
    const { data: sisa } = await supabase
        .from("wallet_transactions")
        .select("id, reference_id, type")
        .like("reference_id", "DIAG-%");
    console.log("  baris uji tersisa:", (sisa || []).length);
})();
