/**
 * 1. Hapus baris uji terakhir (dari uji e2e, bukan transaksi nyata).
 * 2. SELIDIKI 24 topup PENDING: apakah pelanggan SUDAH BAYAR?
 *
 * Ini penting: bug sistem saldo membuat creditWallet gagal SETELAH
 * pembayaran diterima. Kalau begitu, topup ini adalah UANG PELANGGAN yang
 * sudah masuk tapi belum pernah dikreditkan — kewajiban toko.
 *
 * Skrip ini HANYA MEMBACA topup. Tidak mengubah status apa pun.
 */
"use strict";

const supabase = require("./config/db");

(async () => {
    // ── 1. Bersihkan baris uji terakhir ─────────────────────────────
    const refUji = "RSL-CEK-42-mobile-legends-12345678-2123-29853219";
    const { data: cek } = await supabase
        .from("wallet_transactions")
        .select("id, user_id, created_at")
        .eq("reference_id", refUji)
        .maybeSingle();

    if (cek && cek.user_id === 42) {
        await supabase.from("wallet_transactions").delete().eq("id", cek.id);
        console.log(`  baris uji dihapus: ${refUji}`);
    }
    const { count } = await supabase
        .from("wallet_transactions")
        .select("*", { count: "exact", head: true });
    console.log(`  ledger sekarang: ${count} baris\n`);

    // ── 2. Struktur tabel topup ─────────────────────────────────────
    const { data: contoh } = await supabase.from("wallet_topups").select("*").limit(1);
    if (contoh && contoh[0]) {
        console.log("  kolom wallet_topups:", Object.keys(contoh[0]).join(", "), "\n");
    }

    // ── 3. Selidiki yang PENDING ────────────────────────────────────
    const { data: topup } = await supabase
        .from("wallet_topups")
        .select("*")
        .order("created_at", { ascending: true });

    const pending = (topup || []).filter((t) => String(t.status).toUpperCase() === "PENDING");
    console.log(`  ── ${pending.length} TOPUP PENDING ──\n`);

    let totalNilai = 0;
    pending.forEach((t, i) => {
        const nilai = Number(t.amount || 0);
        totalNilai += nilai;
        // Tanda pembayaran sudah masuk: ada id transaksi / waktu bayar
        const tandaBayar = [
            t.paid_at && `paid_at=${t.paid_at}`,
            t.payment_reference && `ref=${String(t.payment_reference).slice(0, 24)}`,
            t.external_id && `ext=${String(t.external_id).slice(0, 24)}`,
            t.ipaymu_transaction_id && `ipaymu=${String(t.ipaymu_transaction_id).slice(0, 20)}`,
            t.payment_status && `status_bayar=${t.payment_status}`,
            t.paid_amount && `dibayar=Rp${t.paid_amount}`,
            t.callback_at && `callback=${t.callback_at}`
        ].filter(Boolean);

        console.log(`  ${String(i + 1).padStart(2)}. ${t.id} | user ${t.user_id} | Rp${nilai.toLocaleString("id-ID")}`);
        console.log(`      dibuat: ${t.created_at} | metode: ${t.payment_method || "-"}`);
        console.log(`      TANDA BAYAR: ${tandaBayar.length ? tandaBayar.join(", ") : "(tidak ada — kemungkinan belum bayar)"}`);
    });

    console.log(`\n  TOTAL nilai 24 topup: Rp${totalNilai.toLocaleString("id-ID")}`);
})();
