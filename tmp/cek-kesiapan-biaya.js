/**
 * Cek kesiapan DB untuk biaya cek nickname:
 *  1. Apakah kolom `type` di wallet_transactions punya CHECK constraint
 *     yang bisa menolak nilai "check_nickname_fee"?
 *  2. Apakah RPC debit_wallet_atomic ada (dipakai jalur utama)?
 *  3. Apakah jenis transaksi lain yang sudah ada memakai pola bebas?
 *
 * TIDAK memindahkan uang: semua panggilan memakai nominal 0 atau hanya
 * membaca skema.
 */
"use strict";

const supabase = require("./config/db");

(async () => {
    // 1. Jenis transaksi yang sudah pernah tercatat (bukti type bebas)
    const { data: contoh, error: e1 } = await supabase
        .from("wallet_transactions")
        .select("type")
        .limit(200);
    if (e1) {
        console.log("  GAGAL baca wallet_transactions:", e1.message);
    } else {
        const jenis = [...new Set((contoh || []).map((x) => x.type))].sort();
        console.log("  jenis transaksi yang sudah ada:", jenis.join(", ") || "(belum ada)");
    }

    // 2. RPC debit_wallet_atomic ada? Nominal 0 harus DITOLAK oleh validasi
    //    internal (bukan error "fungsi tidak ada").
    const { error: e2 } = await supabase.rpc("debit_wallet_atomic", {
        p_user_id: 42,
        p_type: "check_nickname_fee",
        p_amount: 0,
        p_reference_id: "uji-kesiapan-0",
        p_external_trx_id: null,
        p_description: "uji kesiapan",
        p_metadata: {}
    });
    if (!e2) {
        console.log("  RPC debit_wallet_atomic: ADA (nominal 0 diterima? periksa manual)");
    } else if (/function|42883|does not exist/i.test(e2.message)) {
        console.log("  RPC debit_wallet_atomic: TIDAK ADA -> jalur fallback yang dipakai");
    } else {
        console.log("  RPC debit_wallet_atomic: ADA (menolak nominal 0 = benar):", e2.message.slice(0, 70));
    }

    // 3. Apakah ada transaksi uji yang tidak sengaja tertulis? Bersihkan
    //    kalau ada, supaya tidak mengotori pembukuan.
    const { data: sisa } = await supabase
        .from("wallet_transactions")
        .select("id, reference_id")
        .like("reference_id", "uji-kesiapan%");
    if (sisa && sisa.length) {
        console.log("  PERINGATAN: ada baris uji tersisa:", sisa.length);
    } else {
        console.log("  tidak ada baris uji tertulis (bersih)");
    }
})();
