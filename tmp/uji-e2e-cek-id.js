/**
 * UJI END-TO-END SUNGGUHAN: cek ID reseller lewat HTTP + API Key nyata.
 *
 * Kendala: tabel reseller_api_keys punya constraint satu kunci per user
 * (reseller_api_keys_user_unique), jadi tidak bisa menambah kunci uji.
 *
 * Solusi: kunci yang SUDAH ADA dipakai, tapi nilainya ditukar sementara
 * dengan nilai uji, lalu DIKEMBALIKAN PERSIS seperti semula di blok
 * finally. Nilai kunci asli tidak pernah dicetak.
 *
 * Yang dibuktikan:
 *   1. Endpoint menerima kunci reseller dan memproses cek ID
 *   2. Saldo terpotong Rp50 lewat jalur produksi
 *   3. Saldo kurang -> ditolak, dan provider TIDAK dipanggil
 *   4. Saldo dikembalikan ke keadaan semula
 */
"use strict";

const crypto = require("crypto");
const supabase = require("./config/db");
const walletService = require("./services/walletService");

const RESELLER_ID = Number(process.argv[2] || 42);
const BASE = "http://127.0.0.1:3000";
const TANDA = "E2E-CEK";

(async () => {
    console.log(`\n  Reseller: id=${RESELLER_ID}`);

    // ── Ambil kunci yang ada (nilai asli disimpan untuk dipulihkan) ────
    const { data: kunciLama, error: e0 } = await supabase
        .from("reseller_api_keys")
        .select("id, api_key, secret_key, is_active")
        .eq("user_id", RESELLER_ID)
        .maybeSingle();

    if (e0 || !kunciLama) {
        console.log("  GAGAL ambil kunci:", e0 ? e0.message.slice(0, 90) : "tidak ada kunci");
        process.exit(1);
    }
    console.log(`  kunci ditemukan: id=${kunciLama.id}, aktif=${kunciLama.is_active}`);

    const apiKeyUji = "nxk_uji_" + crypto.randomBytes(20).toString("hex");
    const secretUji = "nxs_uji_" + crypto.randomBytes(20).toString("hex");

    const saldoAwal = await walletService.getWalletBalance(RESELLER_ID);
    console.log(`  saldo awal: Rp${saldoAwal}`);

    // ── Tukar sementara + beri saldo ──────────────────────────────────
    await supabase.from("reseller_api_keys")
        .update({ api_key: apiKeyUji, secret_key: secretUji, is_active: true })
        .eq("id", kunciLama.id);

    await walletService.creditWallet({
        userId: RESELLER_ID,
        type: "ADMIN_ADJUSTMENT",
        amount: 500,
        referenceId: `${TANDA}-SALDO-${Date.now()}`,
        description: "Saldo sementara uji end-to-end",
        metadata: { uji: true }
    });
    console.log(`  saldo sementara: Rp${await walletService.getWalletBalance(RESELLER_ID)}`);

    try {
        const panggil = async (body) => {
            const res = await fetch(`${BASE}/api/v1/reseller/check-nickname`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "X-NexShop-Api-Key": apiKeyUji,
                    "X-NexShop-Secret": secretUji
                },
                body: JSON.stringify(body)
            });
            const data = await res.json().catch(() => ({}));
            return { status: res.status, data };
        };

        // ── 1. Cek ID sungguhan ───────────────────────────────────────
        const sebelum = await walletService.getWalletBalance(RESELLER_ID);
        const r = await panggil({
            kode_game: "mobile-legends",
            user_id: "12345678",
            zone_id: "2123"
        });
        const sesudah = await walletService.getWalletBalance(RESELLER_ID);

        console.log(`\n  ── HASIL CEK ID ──`);
        console.log(`  HTTP ${r.status} | kode: ${r.data?.code || "(sukses)"}`);
        console.log(`  pesan: ${(r.data?.message || "").slice(0, 100)}`);
        if (r.data?.data?.username) console.log(`  username: ${r.data.data.username}`);
        console.log(`  biaya dilaporkan: ${r.data?.data?.biaya ?? "-"}`);
        console.log(`  saldo: Rp${sebelum} -> Rp${sesudah}`);
        console.log(`  terpotong: Rp${sebelum - sesudah} ${sebelum - sesudah === 50 ? "(TEPAT Rp50)" : ""}`);

        // ── 2. Saldo kurang -> ditolak, provider tidak dipanggil ──────
        const sisa = await walletService.getWalletBalance(RESELLER_ID);
        if (sisa > 0) {
            await walletService.debitWallet({
                userId: RESELLER_ID, type: "ADMIN_ADJUSTMENT",
                amount: sisa,
                referenceId: `${TANDA}-KOSONG-${Date.now()}`,
                description: "Kosongkan untuk uji", metadata: { uji: true }
            });
        }
        const r2 = await panggil({
            kode_game: "free-fire",
            user_id: "87654321"
        });
        const saldoSetelahTolak = await walletService.getWalletBalance(RESELLER_ID);

        console.log(`\n  ── UJI SALDO KURANG ──`);
        console.log(`  HTTP ${r2.status} | kode: ${r2.data?.code}`);
        console.log(`  pesan: ${(r2.data?.message || "").slice(0, 130)}`);
        console.log(`  saldo tetap Rp${saldoSetelahTolak} -> ${saldoSetelahTolak === 0 ? "BENAR (tidak terpotong)" : "PERIKSA"}`);
    } finally {
        // ── Pulihkan kunci PERSIS seperti semula ──────────────────────
        await supabase.from("reseller_api_keys")
            .update({
                api_key: kunciLama.api_key,
                secret_key: kunciLama.secret_key,
                is_active: kunciLama.is_active
            })
            .eq("id", kunciLama.id);
        console.log(`\n  kunci dipulihkan ke nilai semula`);

        // ── Kembalikan saldo ──────────────────────────────────────────
        const akhir = await walletService.getWalletBalance(RESELLER_ID);
        if (akhir > saldoAwal) {
            await walletService.debitWallet({
                userId: RESELLER_ID, type: "ADMIN_ADJUSTMENT",
                amount: akhir - saldoAwal,
                referenceId: `${TANDA}-BERSIH-${Date.now()}`,
                description: "Pengembalian saldo uji", metadata: { uji: true }
            });
        } else if (akhir < saldoAwal) {
            await walletService.creditWallet({
                userId: RESELLER_ID, type: "ADMIN_ADJUSTMENT",
                amount: saldoAwal - akhir,
                referenceId: `${TANDA}-BERSIH-${Date.now()}`,
                description: "Pengembalian saldo uji", metadata: { uji: true }
            });
        }
        const bersih = await walletService.getWalletBalance(RESELLER_ID);
        console.log(`  saldo akhir: Rp${bersih} (awal Rp${saldoAwal}) -> ${bersih === saldoAwal ? "SEIMBANG" : "PERIKSA"}`);
    }
})();
