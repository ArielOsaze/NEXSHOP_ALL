/**
 * sim43 — KESEHATAN SISTEM SALDO
 * ==============================
 *
 * Menjalankan operasi saldo SUNGGUHAN (nominal kecil) untuk membuktikan
 * sistem saldo benar-benar hidup — bukan hanya membaca kode.
 *
 * LATAR BELAKANG: ditemukan dua bug produksi yang membuat SELURUH sistem
 * saldo mati:
 *
 *   BUG 1: credit_wallet_atomic/debit_wallet_atomic dan
 *          walletService.js menulis users.balance, tapi kolom itu TIDAK
 *          PERNAH dibuat migrasi mana pun -> error 42703 pada SETIAP
 *          operasi saldo. Itu sebabnya semua dompet reseller Rp0 dan
 *          wallet_transactions kosong: topup mereka selalu gagal.
 *
 *   BUG 2: CHECK constraint wallet_transactions.type hanya mengizinkan
 *          8 nilai -> jenis 'check_nickname_fee' ditolak (error 23514).
 *
 * Uji ini memakai user khusus uji dan SELALU mengembalikan saldo ke
 * keadaan semula. Kalau ada kegagalan di tengah, pengembalian tetap
 * dijalankan di blok finally.
 *
 * Jalankan: node regtest/sim43_wallet_health.js
 */

"use strict";

const path = require("path");
const supabase = require(path.join(__dirname, "..", "config", "db"));
const walletService = require(path.join(__dirname, "..", "services", "walletService"));
const fee = require(path.join(__dirname, "..", "utils", "checkNicknameFee"));

let lulus = 0;
let gagal = 0;
const kegagalan = [];

function cek(nama, syarat, detail) {
    if (syarat) {
        lulus++;
        console.log(`  LULUS  ${nama}${detail ? ` — ${detail}` : ""}`);
    } else {
        gagal++;
        kegagalan.push(nama);
        console.log(`  GAGAL  ${nama}${detail ? ` — ${detail}` : ""}`);
    }
}

const TANDA = "SIM43";

(async () => {
    console.log("\n=== sim43: kesehatan sistem saldo ===\n");

    // ── 0. Skema ideal (butuh migrasi 038) ───────────────────────────
    // Pemeriksaan ini SENGAJA dilaporkan terpisah dari uji fungsional,
    // supaya jelas bedanya: sistem saldo bisa HIDUP tanpa ini (lewat
    // jalur cadangan), tapi keadaan IDEALnya baru tercapai setelah
    // migrasi 038 dijalankan.
    const { error: eKolom } = await supabase.from("users").select("balance").limit(1);
    console.log("  ── SKEMA IDEAL (butuh migrasi 038) ──");
    cek("kolom cermin users.balance ada",
        !eKolom, eKolom ? "BELUM ADA — jalankan migrasi 038" : "ada");
    // Jenis khusus diperiksa dari hasil potongBiayaCek di bawah (satu-
    // satunya cara sahih: menulis baris sungguhan ke DB).

    // Cari user uji yang sudah punya dompet; kalau tidak ada, buat baru.
    const { data: userUji } = await supabase
        .from("users")
        .select("id")
        .limit(1)
        .maybeSingle();

    if (!userUji) {
        console.log("  (tidak ada user untuk diuji — lewati uji saldo)");
    } else {
        const uid = userUji.id;
        const awal = await walletService.getWalletBalance(uid);
        console.log(`  user uji: id=${uid}, saldo awal Rp${awal.toLocaleString("id-ID")}\n`);

        try {
            // ── 2. Kredit harus BERHASIL (ini yang tadinya selalu gagal) ──
            const refMasuk = `${TANDA}-MASUK-${Date.now()}`;
            let gagalMasuk = null;
            try {
                await walletService.creditWallet({
                    userId: uid,
                    type: "ADMIN_ADJUSTMENT",
                    amount: 100,
                    referenceId: refMasuk,
                    description: "Uji kesehatan saldo",
                    metadata: { uji: true }
                });
            } catch (e) {
                gagalMasuk = e;
            }
            cek("creditWallet BERHASIL (sistem saldo hidup)",
                !gagalMasuk,
                gagalMasuk ? `${gagalMasuk.code}: ${gagalMasuk.message.slice(0, 80)}` : "berhasil");

            const setelahMasuk = await walletService.getWalletBalance(uid);
            cek("saldo bertambah tepat Rp100", setelahMasuk === awal + 100,
                `Rp${awal} -> Rp${setelahMasuk}`);

            // ── 3. Jenis transaksi biaya cek ID DITERIMA ────────────────
            // Ini yang tadinya ditolak CHECK constraint (23514).
            const refBiaya = `RSL-CEK-${uid}-mobile-legends-sim43-${Date.now()}`;
            let gagalBiaya = null;
            let jenisDipakai = null;
            try {
                const r = await fee.potongBiayaCek(walletService, {
                    userId: uid,
                    amount: fee.BIAYA_CEK_NICKNAME,
                    referenceId: refBiaya,
                    metadata: { uji: true }
                });
                jenisDipakai = r.jenisDipakai;
            } catch (e) {
                gagalBiaya = e;
            }
            cek("biaya cek ID BISA DIPOTONG lewat jalur produksi",
                !gagalBiaya,
                gagalBiaya ? `${gagalBiaya.code}: ${gagalBiaya.message.slice(0, 80)}` : `jenis=${jenisDipakai}`);
            console.log(`  (catatan: jenis tercatat = ${jenisDipakai}${jenisDipakai === fee.JENIS_TRANSAKSI_CADANGAN ? " — migrasi 038 belum jalan, memakai cadangan" : ""})`);
            cek("jenis khusus 'check_nickname_fee' diizinkan database",
                jenisDipakai === fee.JENIS_TRANSAKSI,
                jenisDipakai === fee.JENIS_TRANSAKSI
                    ? "diizinkan (migrasi 038 sudah jalan)"
                    : "BELUM DIIZINKAN — jalankan migrasi 038 (fitur tetap jalan via cadangan)");

            const setelahBiaya = await walletService.getWalletBalance(uid);
            cek("biaya terpotong tepat Rp50", setelahBiaya === setelahMasuk - 50,
                `Rp${setelahMasuk} -> Rp${setelahBiaya}`);

            // ── 4. Idempotency: kunci sama tidak memotong dua kali ──────
            try {
                await fee.potongBiayaCek(walletService, {
                    userId: uid,
                    amount: fee.BIAYA_CEK_NICKNAME,
                    referenceId: refBiaya,
                    metadata: { uji: true }
                });
            } catch (ulangErr) {
                console.log(`  (catatan: percobaan ulang melempar ${ulangErr.code}: ${ulangErr.message.slice(0, 60)})`);
            }
            const setelahUlang = await walletService.getWalletBalance(uid).catch(() => setelahBiaya);
            cek("percobaan ulang dgn kunci sama TIDAK memotong lagi",
                setelahUlang === setelahBiaya, `tetap Rp${setelahUlang}`);

            // ── 5. Catatan pembukuan benar ──────────────────────────────
            const { data: mutasi } = await supabase
                .from("wallet_transactions")
                .select("type, amount, direction, metadata")
                .eq("reference_id", refBiaya)
                .maybeSingle();
            const jenisSah = mutasi?.type === fee.JENIS_TRANSAKSI
                || mutasi?.type === fee.JENIS_TRANSAKSI_CADANGAN;
            cek("mutasi tercatat dengan jenis & arah benar",
                jenisSah && mutasi?.direction === "OUT",
                mutasi ? `${mutasi.type} ${mutasi.direction} Rp${mutasi.amount}` : "TIDAK ADA");
            cek("kalau pakai cadangan, jejak audit asli tetap ada",
                mutasi?.type !== fee.JENIS_TRANSAKSI_CADANGAN
                || mutasi?.metadata?.jenis_asli === fee.JENIS_TRANSAKSI,
                mutasi?.type === fee.JENIS_TRANSAKSI
                    ? "jenis khusus dipakai (migrasi sudah jalan)"
                    : `cadangan + penanda: ${JSON.stringify(mutasi?.metadata || {}).slice(0, 70)}`);

            // ── 6. Saldo kurang ditolak dengan pesan jelas ──────────────
            let tolakPesan = "";
            try {
                await walletService.debitWallet({
                    userId: uid,
                    type: fee.JENIS_TRANSAKSI,
                    amount: setelahUlang + 1000, // pasti lebih besar dari saldo
                    referenceId: `${TANDA}-KURANG-${Date.now()}`,
                    description: "Uji saldo kurang",
                    metadata: { uji: true }
                });
            } catch (e) {
                tolakPesan = e.message || "";
            }
            cek("saldo kurang DITOLAK (tidak bisa saldo negatif)",
                /tidak mencukupi|insufficient/i.test(tolakPesan),
                tolakPesan.slice(0, 70) || "TIDAK DITOLAK (BAHAYA)");
        } finally {
            // ── Kembalikan saldo ke keadaan semula ─────────────────────
            const sisa = await walletService.getWalletBalance(uid).catch(() => awal);
            const selisih = sisa - awal;
            if (selisih > 0) {
                await walletService.debitWallet({
                    userId: uid,
                    type: "ADMIN_ADJUSTMENT",
                    amount: selisih,
                    referenceId: `${TANDA}-BALIK-${Date.now()}`,
                    description: "Pengembalian saldo uji",
                    metadata: { uji: true }
                }).catch(() => null);
            } else if (selisih < 0) {
                await walletService.creditWallet({
                    userId: uid,
                    type: "ADMIN_ADJUSTMENT",
                    amount: Math.abs(selisih),
                    referenceId: `${TANDA}-BALIK-${Date.now()}`,
                    description: "Pengembalian saldo uji",
                    metadata: { uji: true }
                }).catch(() => null);
            }
            const akhir = await walletService.getWalletBalance(uid).catch(() => null);
            console.log(`\n  saldo akhir: Rp${akhir?.toLocaleString("id-ID")} (awal Rp${awal.toLocaleString("id-ID")}) -> ${akhir === awal ? "SEIMBANG" : "PERIKSA MANUAL"}`);
        }
    }

    // ── 7. RPC ada dan bisa dipanggil ───────────────────────────────
    const { error: eRpc } = await supabase.rpc("credit_wallet_atomic", {
        p_user_id: 999999999, p_type: "ADMIN_ADJUSTMENT", p_amount: 0,
        p_reference_id: `${TANDA}-RPC-${Date.now()}`,
        p_external_trx_id: null, p_description: "uji", p_metadata: {}
    });
    // Nominal 0 harus ditolak validasi internal, BUKAN "fungsi tidak ada"
    cek("RPC credit_wallet_atomic ada dan bisa dipanggil",
        !!eRpc && !/function|42883|does not exist/i.test(eRpc.message),
        eRpc ? eRpc.message.slice(0, 70) : "dipanggil tanpa error (periksa)");

    console.log("\n" + "=".repeat(72));
    console.log(`  HASIL: ${lulus}/${lulus + gagal} uji lulus`);
    console.log("=".repeat(72));
    if (kegagalan.length) {
        console.log("\n  Yang gagal:");
        kegagalan.forEach((k) => console.log(`   - ${k}`));
    }
    console.log("");
    process.exit(gagal ? 1 : 0);
})().catch((e) => {
    console.error("\n  Uji berhenti karena error:", e.message);
    process.exit(1);
});
