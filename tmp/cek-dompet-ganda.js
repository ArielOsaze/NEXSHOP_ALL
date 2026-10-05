/**
 * Cek apakah ada user dengan LEBIH DARI SATU baris dompet.
 *
 * Penting: getOrCreateWallet() memfilter HANYA dengan user_id dan memakai
 * .maybeSingle(). Kalau ada dua baris dompet untuk satu user, panggilan itu
 * MELEMPAR ERROR "multiple rows returned", dan cek nickname akan dijawab
 * 503 (bukan 402) — reseller tidak bisa cek ID sama sekali.
 *
 * Sekaligus memastikan: saldo yang dipotong cek nickname adalah saldo yang
 * SAMA dengan yang diisi lewat /api/wallet/topup, sehingga reseller benar-
 * benar bisa topup sendiri.
 */
"use strict";

const supabase = require("./config/db");

(async () => {
    const { data, error } = await supabase
        .from("wallets")
        .select("user_id, wallet_type, balance");

    if (error) {
        console.log("  GAGAL baca wallets:", error.message);
        return;
    }

    const perUser = {};
    (data || []).forEach((w) => {
        perUser[w.user_id] = perUser[w.user_id] || [];
        perUser[w.user_id].push(w);
    });

    const ganda = Object.entries(perUser).filter(([, arr]) => arr.length > 1);
    console.log("  total baris dompet:", (data || []).length);
    console.log("  jumlah user punya dompet:", Object.keys(perUser).length);
    console.log("  user dengan dompet GANDA:", ganda.length);
    if (ganda.length) {
        ganda.forEach(([uid, arr]) => {
            console.log(`    user ${uid}: ${arr.map((a) => a.wallet_type).join(" + ")}`);
        });
        console.log("  -> BAHAYA: maybeSingle() akan error untuk user ini");
    } else {
        console.log("  -> AMAN: satu dompet per user, maybeSingle() tidak akan bentrok");
    }

    // Tipe dompet yang dipakai
    const tipe = [...new Set((data || []).map((w) => w.wallet_type))];
    console.log("  tipe dompet yang ada:", tipe.join(", "));

    // Dompet reseller yang punya saldo (mereka sudah bisa cek ID)
    const { data: reseller } = await supabase
        .from("users")
        .select("id, email, reseller_status")
        .eq("reseller_status", "approved");
    console.log("  reseller approved:", (reseller || []).length);
    (reseller || []).forEach((r) => {
        const w = perUser[r.id];
        const saldo = w && w[0] ? Number(w[0].balance) : null;
        const bisaCek = saldo !== null && saldo >= 50;
        console.log(`    id=${r.id} saldo=${saldo === null ? "BELUM ADA DOMPET" : "Rp" + saldo} -> ${bisaCek ? "bisa cek" : "perlu topup"}`);
    });
})();
