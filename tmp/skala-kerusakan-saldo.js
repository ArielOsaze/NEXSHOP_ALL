/**
 * Seberapa luas kerusakan sistem saldo?
 *
 * Membuktikan klaim "sistem saldo belum pernah berhasil" dengan menghitung
 * baris di tabel-tabel terkait.
 */
"use strict";

const supabase = require("./config/db");

(async () => {
    for (const tabel of ["wallets", "wallet_transactions", "wallet_topups"]) {
        const { count, error } = await supabase
            .from(tabel)
            .select("*", { count: "exact", head: true });
        console.log(`  ${tabel}: ${error ? "GAGAL " + error.message.slice(0, 50) : (count ?? 0) + " baris"}`);
    }

    // Total saldo yang seharusnya ada
    const { data: w } = await supabase.from("wallets").select("balance");
    const total = (w || []).reduce((a, x) => a + Number(x.balance || 0), 0);
    console.log(`  total saldo semua dompet: Rp${total.toLocaleString("id-ID")}`);

    // Topup yang pernah dibuat (kalau ada, berarti user pernah coba topup)
    const { data: t } = await supabase
        .from("wallet_topups")
        .select("status")
        .limit(500);
    if (t && t.length) {
        const per = {};
        t.forEach((x) => { per[x.status] = (per[x.status] || 0) + 1; });
        console.log("  status topup:", JSON.stringify(per));
    } else {
        console.log("  wallet_topups: tidak ada data");
    }
})();
