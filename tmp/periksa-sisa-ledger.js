/**
 * Periksa baris ledger yang BUKAN milik uji — jangan sampai terhapus.
 */
"use strict";

const supabase = require("./config/db");

(async () => {
    const { data } = await supabase
        .from("wallet_transactions")
        .select("id, reference_id, type, amount, direction, balance_before, balance_after, description, created_at, user_id, metadata");

    console.log(`  baris di ledger: ${(data || []).length}`);
    (data || []).forEach((r) => {
        console.log(`\n  reference_id : ${r.reference_id}`);
        console.log(`  jenis        : ${r.type} ${r.direction} Rp${r.amount}`);
        console.log(`  saldo        : Rp${r.balance_before} -> Rp${r.balance_after}`);
        console.log(`  user_id      : ${r.user_id}`);
        console.log(`  keterangan   : ${r.description}`);
        console.log(`  dibuat       : ${r.created_at}`);
        console.log(`  metadata     : ${JSON.stringify(r.metadata || {})}`);
    });
})();
