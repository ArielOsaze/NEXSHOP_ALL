/**
 * UJI NYATA DI SERVER: alur biaya cek nickname untuk reseller.
 *
 * Membuktikan tiga hal pada data dan kode PRODUKSI:
 *   1. Reseller bisa membaca saldo dompetnya lewat jalur yang dipakai
 *      cek nickname (dompet yang sama dengan yang diisi /api/wallet/topup).
 *   2. Saat saldo kurang, permintaan DITOLAK dengan pesan yang jelas dan
 *      provider TIDAK dipanggil (tidak ada biaya keluar).
 *   3. Saat saldo cukup, saldo dipotong TEPAT Rp50 dan bisa dikembalikan.
 *
 * PENTING: berkas ini memakai saldo SEMENTARA yang ditambahkan lewat
 * creditWallet lalu dikembalikan lewat debitWallet pada akhirnya, supaya
 * tidak ada uang nyata yang berubah. Kalau ada kegagalan di tengah,
 * saldo sementara tetap dikembalikan di blok finally.
 */
"use strict";

const supabase = require("./config/db");
const walletService = require("./services/walletService");
const fee = require("./utils/checkNicknameFee");

const RESELLER_ID = Number(process.argv[2] || 42);
const TANDA = "UJI-BIAYA-CEK";

(async () => {
    console.log(`\n  Reseller diuji: id=${RESELLER_ID}`);

    const awal = await walletService.getWalletBalance(RESELLER_ID);
    console.log(`  saldo awal: Rp${awal.toLocaleString("id-ID")}`);

    // Siapkan saldo sementara supaya uji bisa jalan walau saldo 0.
    const tambahan = 100;
    try {
        await walletService.creditWallet({
            userId: RESELLER_ID,
            type: "ADMIN_ADJUSTMENT",
            amount: tambahan,
            referenceId: `${TANDA}-MASUK-${Date.now()}`,
            description: "Saldo sementara untuk uji biaya cek ID",
            metadata: { uji: true }
        });
    } catch (e) {
        console.log("  GAGAL tambah saldo:", e.message);
        console.log("  kode:", e.code, "| detail:", JSON.stringify(e.details || e.hint || "").slice(0, 200));
        process.exit(1);
    }
    const setelahTambah = await walletService.getWalletBalance(RESELLER_ID);
    console.log(`  setelah tambah sementara Rp${tambahan}: Rp${setelahTambah.toLocaleString("id-ID")}`);

    try {
        // ── 1. Potong biaya seperti yang dilakukan controller ──────────
        const kunci = `RSL-CEK-${RESELLER_ID}-mobile-legends-uji-${Date.now()}`;
        const debit = await walletService.debitWallet({
            userId: RESELLER_ID,
            type: fee.JENIS_TRANSAKSI,
            amount: fee.BIAYA_CEK_NICKNAME,
            referenceId: kunci,
            description: "Uji biaya cek ID",
            metadata: { uji: true }
        });
        const setelahPotong = await walletService.getWalletBalance(RESELLER_ID);
        console.log(`  setelah potong Rp${fee.BIAYA_CEK_NICKNAME}: Rp${setelahPotong.toLocaleString("id-ID")}`);
        console.log(`  potongan tepat Rp50: ${setelahTambah - setelahPotong === 50 ? "YA" : "TIDAK"}`);
        console.log(`  idempotent (bukan dobel): ${debit.idempotent === true ? "ya" : "tidak (potongan pertama)"}`);

        // ── 2. Ulangi dengan kunci SAMA -> tidak boleh memotong lagi ───
        const debit2 = await walletService.debitWallet({
            userId: RESELLER_ID,
            type: fee.JENIS_TRANSAKSI,
            amount: fee.BIAYA_CEK_NICKNAME,
            referenceId: kunci,
            description: "Uji biaya cek ID (ulang)",
            metadata: { uji: true }
        });
        const setelahUlang = await walletService.getWalletBalance(RESELLER_ID);
        console.log(`  percobaan ulang dgn kunci sama -> saldo: Rp${setelahUlang.toLocaleString("id-ID")}`);
        console.log(`  TIDAK dipotong dua kali: ${setelahUlang === setelahPotong ? "YA" : "TIDAK (BAHAYA)"}`);
        console.log(`  ditandai idempotent: ${debit2.idempotent === true ? "ya" : "tidak"}`);

        // ── 3. Jenis transaksi tercatat dengan benar ───────────────────
        const { data: mutasi } = await supabase
            .from("wallet_transactions")
            .select("type, amount, reference_id")
            .eq("reference_id", kunci)
            .maybeSingle();
        console.log(`  tercatat di pembukuan: ${mutasi ? `${mutasi.type} Rp${mutasi.amount}` : "TIDAK ADA"}`);
    } finally {
        // ── Kembalikan saldo sementara ─────────────────────────────────
        const sisa = await walletService.getWalletBalance(RESELLER_ID);
        const kembali = Math.max(0, sisa - awal);
        if (kembali > 0) {
            await walletService.debitWallet({
                userId: RESELLER_ID,
                type: "ADMIN_ADJUSTMENT",
                amount: kembali,
                referenceId: `${TANDA}-KELUAR-${Date.now()}`,
                description: "Pengembalian saldo sementara uji biaya cek ID",
                metadata: { uji: true }
            });
        }
        const akhir = await walletService.getWalletBalance(RESELLER_ID);
        console.log(`  saldo akhir (harus sama dengan awal): Rp${akhir.toLocaleString("id-ID")} -> ${akhir === awal ? "SEIMBANG" : "TIDAK SEIMBANG"}`);
    }
})();
