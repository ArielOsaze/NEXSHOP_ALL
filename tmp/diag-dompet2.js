/**
 * Uji RPC dengan JENIS TRANSAKSI YANG VALID (TOPUP) untuk memisahkan dua
 * kemungkinan penyebab kegagalan:
 *   (a) CHECK constraint menolak jenis baru, atau
 *   (b) RPC menulis users.balance yang tidak ada.
 *
 * Nominal 1 rupiah, dan langsung dikembalikan di akhir.
 */
"use strict";

const supabase = require("./config/db");

(async () => {
    const ref = `DIAG2-${Date.now()}`;

    // Jenis VALID menurut constraint migrasi 011
    const { data, error } = await supabase.rpc("credit_wallet_atomic", {
        p_user_id: 42,
        p_type: "TOPUP",
        p_amount: 1,
        p_reference_id: ref,
        p_external_trx_id: null,
        p_description: "diagnosa jenis valid",
        p_metadata: {}
    });

    if (error) {
        console.log("  RPC dgn jenis VALID (TOPUP): GAGAL");
        console.log("    pesan:", error.message.slice(0, 130));
        console.log("    kode:", error.code);
        console.log("    -> berarti penyebabnya BUKAN constraint jenis");
    } else {
        console.log("  RPC dgn jenis VALID (TOPUP): BERHASIL, saldo =", data?.balance_after);
        console.log("    -> berarti RPC TIDAK menyentuh users.balance (aman)");
        console.log("    -> penyebab kegagalan sebelumnya = CHECK constraint jenis");

        // Kembalikan 1 rupiah
        const { error: e2 } = await supabase.rpc("debit_wallet_atomic", {
            p_user_id: 42,
            p_type: "ADJUSTMENT",
            p_amount: 1,
            p_reference_id: ref + "-BALIK",
            p_external_trx_id: null,
            p_description: "pengembalian",
            p_metadata: {}
        });
        console.log("    pengembalian:", e2 ? "GAGAL " + e2.message.slice(0, 80) : "OK");
    }

    // Berapa jenis yang BENAR-BENAR diterima DB? Uji satu per satu.
    console.log("\n  Menguji jenis transaksi yang akan dipakai:");
    const kandidat = ["ADJUSTMENT", "ADMIN_ADJUSTMENT", "PURCHASE", "check_nickname_fee"];
    for (const t of kandidat) {
        const r = `DIAG3-${t}-${Date.now()}`;
        const { error: e } = await supabase.rpc("credit_wallet_atomic", {
            p_user_id: 42, p_type: t, p_amount: 1, p_reference_id: r,
            p_external_trx_id: null, p_description: "uji jenis", p_metadata: {}
        });
        if (e) {
            console.log(`    ${t}: DITOLAK (${e.code}) ${e.message.slice(0, 60)}`);
        } else {
            console.log(`    ${t}: DITERIMA`);
            await supabase.rpc("debit_wallet_atomic", {
                p_user_id: 42, p_type: "ADJUSTMENT", p_amount: 1,
                p_reference_id: r + "-BALIK", p_external_trx_id: null,
                p_description: "pengembalian", p_metadata: {}
            });
        }
    }

    const { data: sisa } = await supabase
        .from("wallet_transactions")
        .select("reference_id")
        .like("reference_id", "DIAG%");
    console.log("\n  baris uji tersisa:", (sisa || []).length);
})();
