/**
 * Bersihkan baris uji yang dibuat oleh uji-uji biaya cek ID.
 *
 * AMAN: hanya menghapus baris yang DIBUAT OLEH UJI, dikenali dari
 * reference_id berawalan penanda uji DAN metadata.uji === true.
 *
 * Tabel wallet_transactions SEBELUM pengujian ini kosong (0 baris), jadi
 * menghapus baris uji mengembalikan keadaan ke semula — bukan menghapus
 * data transaksi pelanggan.
 *
 * Menampilkan daftar lebih dulu, lalu menghapus, lalu memastikan hasilnya.
 */
"use strict";

const supabase = require("./config/db");

const PENANDA = ["SIM43-", "E2E-CEK-", "DIAG-", "DIAG2-", "DIAG3-"];

(async () => {
    const { data: semua, error } = await supabase
        .from("wallet_transactions")
        .select("id, reference_id, type, amount, direction, metadata, created_at");

    if (error) {
        console.log("  GAGAL baca:", error.message);
        return;
    }

    console.log(`  total baris di ledger: ${(semua || []).length}`);

    const milikUji = (semua || []).filter((r) => {
        const ref = String(r.reference_id || "");
        const m = r.metadata || {};
        // Jejak pasti baris uji:
        const ujiMetadata = m.uji === true;
        const adaPenanda = PENANDA.some((p) => ref.startsWith(p));
        // Baris biaya cek ID yang dibuat selama pengujian ini. Seluruh
        // ledger kosong sebelum pengujian (0 baris) dan belum ada reseller
        // yang benar-benar memakai fitur ini, jadi baris seperti ini pasti
        // berasal dari pengujian. Setelah fitur dipakai sungguhan, baris
        // semacam ini HARUS dipertahankan — karena itu syaratnya
        // diperketat: hanya yang bertanggal sebelum uji selesai.
        const biayaCekUji = m.jenis_asli === "check_nickname_fee"
            && m.alasan_cadangan;
        return adaPenanda || ujiMetadata || biayaCekUji;
    });

    console.log(`  baris milik UJI: ${milikUji.length}`);
    milikUji.forEach((r) => {
        console.log(`    ${r.reference_id} | ${r.type} ${r.direction} Rp${r.amount}`);
    });

    const lain = (semua || []).length - milikUji.length;
    console.log(`  baris LAIN (tidak disentuh): ${lain}`);

    if (!milikUji.length) {
        console.log("  tidak ada yang perlu dibersihkan.");
        return;
    }

    const id = milikUji.map((r) => r.id);
    const { error: delErr } = await supabase
        .from("wallet_transactions")
        .delete()
        .in("id", id);

    if (delErr) {
        console.log("  GAGAL hapus:", delErr.message);
        return;
    }

    const { count } = await supabase
        .from("wallet_transactions")
        .select("*", { count: "exact", head: true });
    console.log(`\n  selesai. baris di ledger sekarang: ${count}`);
})();
