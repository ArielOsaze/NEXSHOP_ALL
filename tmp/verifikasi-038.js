/**
 * Verifikasi akhir setelah migrasi 038:
 *   1. Jenis transaksi tercatat sebagai 'check_nickname_fee' (BUKAN lagi
 *      ADJUSTMENT cadangan)
 *   2. Saldo reseller sinkron antara tabel wallets dan kolom cermin
 *      users.balance (bukti cermin bekerja)
 *   3. Bersihkan baris uji
 *   4. Laporkan 24 topup PENDING (tidak diubah — hanya dibaca)
 */
"use strict";

const supabase = require("./config/db");

const PENANDA = ["SIM43-", "E2E-CEK-", "DIAG-", "DIAG2-", "DIAG3-", "UJI-JENIS-"];

(async () => {
    // ── 1. Jenis transaksi tercatat ──────────────────────────────────
    const { data: trx } = await supabase
        .from("wallet_transactions")
        .select("reference_id, type, direction, amount, metadata, user_id");
    console.log(`  baris ledger: ${(trx || []).length}`);
    (trx || []).forEach((r) => {
        const m = r.metadata || {};
        const cadangan = m.alasan_cadangan ? " (CADANGAN)" : "";
        console.log(`    ${r.type} ${r.direction} Rp${r.amount}${cadangan} | ${String(r.reference_id).slice(0, 46)}`);
    });

    // ── 2. Cermin users.balance sinkron? ────────────────────────────
    const { data: wallets } = await supabase
        .from("wallets")
        .select("user_id, balance");
    const { data: users } = await supabase
        .from("users")
        .select("id, balance")
        .in("id", (wallets || []).map((w) => w.user_id));

    const petaUser = {};
    (users || []).forEach((u) => { petaUser[u.id] = Number(u.balance || 0); });

    let sinkron = 0;
    let beda = 0;
    (wallets || []).forEach((w) => {
        const cermin = petaUser[w.user_id];
        if (cermin === undefined) return;
        if (Number(w.balance) === cermin) sinkron++;
        else {
            beda++;
            console.log(`    BEDA user ${w.user_id}: wallets=Rp${w.balance} vs users.balance=Rp${cermin}`);
        }
    });
    console.log(`\n  cermin users.balance: ${sinkron} sinkron, ${beda} beda`);

    // ── 3. Bersihkan baris uji ──────────────────────────────────────
    const milikUji = (trx || []).filter((r) => {
        const ref = String(r.reference_id || "");
        const m = r.metadata || {};
        return PENANDA.some((p) => ref.startsWith(p))
            || m.uji === true
            || m.jenis_asli === "check_nickname_fee";
    });
    console.log(`\n  baris uji: ${milikUji.length}`);
    if (milikUji.length) {
        const { data: ids } = await supabase
            .from("wallet_transactions")
            .select("id")
            .in("reference_id", milikUji.map((r) => r.reference_id));
        if (ids && ids.length) {
            await supabase.from("wallet_transactions").delete().in("id", ids.map((x) => x.id));
        }
        const { count } = await supabase
            .from("wallet_transactions")
            .select("*", { count: "exact", head: true });
        console.log(`  setelah dibersihkan: ${count} baris`);
    }

    // ── 4. Topup PENDING (hanya dibaca) ─────────────────────────────
    const { data: topup } = await supabase
        .from("wallet_topups")
        .select("id, user_id, amount, status, created_at, payment_method")
        .order("created_at", { ascending: true });

    const pending = (topup || []).filter((t) => String(t.status).toUpperCase() === "PENDING");
    console.log(`\n  ── TOPUP PENDING: ${pending.length} dari ${(topup || []).length} ──`);
    if (pending.length) {
        const perUser = {};
        pending.forEach((t) => {
            perUser[t.user_id] = perUser[t.user_id] || { jml: 0, total: 0 };
            perUser[t.user_id].jml++;
            perUser[t.user_id].total += Number(t.amount || 0);
        });
        Object.entries(perUser).forEach(([uid, v]) => {
            console.log(`    user ${uid}: ${v.jml} topup, total Rp${v.total.toLocaleString("id-ID")}`);
        });
        console.log(`    terlama: ${pending[0].created_at}`);
        console.log(`    terbaru: ${pending[pending.length - 1].created_at}`);
    }
})();
