"use strict";

// ===========================================================
// KEBIJAKAN KEGAGALAN TOPUP SUPPLIER (TokoVoucher)
//
// Sebelum ini SEMUA balasan gagal dari TokoVoucher diperlakukan sama:
// status order langsung jadi "gagal". Padahal ada dua jenis kegagalan yang
// sangat berbeda akibatnya:
//
//  1. GAGAL SEMENTARA (transient) — cut off harian bank/e-wallet, "produk
//     sedang gangguan", "gagal dari biller", timeout. Kalau dicoba lagi
//     beberapa saat kemudian, hampir selalu berhasil. Contoh nyata: DANA
//     punya jendela cut off sekitar 23:00–00:30 WIB; order yang dikirim di
//     jam itu ditolak dengan "Sedang Proses Cut Off, Silahkan Coba kembali
//     di jam 00:30" — padahal produknya sehat.
//
//  2. GAGAL PERMANEN — nomor tujuan salah, akun kena region lock, saldo
//     supplier kurang, produk tidak ada. Mencoba ulang tidak akan menolong;
//     yang dibutuhkan pelanggan adalah pemberitahuan + pengembalian dana.
//
// Menyamakan keduanya bikin pelanggan melihat "gagal" padahal cuma perlu
// tunggu cut off selesai, dan order yang sebenarnya bisa diselamatkan
// berhenti begitu saja tanpa pernah dicoba lagi.
//
// Modul ini HANYA mengklasifikasi teks balasan supplier. Tidak menyentuh
// database, tidak mengirim notifikasi — supaya bisa diuji tanpa jaringan.
// ===========================================================

const FAILURE_KIND = Object.freeze({
    TRANSIENT: "transient",
    PERMANENT: "permanent"
});

// Jeda sebelum dicoba ulang. Sengaja bertingkat: percobaan pertama cepat
// (gangguan biasanya lewat dalam hitungan menit), lalu makin jarang supaya
// tidak membebani supplier kalau gangguannya panjang.
const RETRY_BACKOFF_MS = Object.freeze([
    5 * 60 * 1000,      // percobaan ulang ke-1: 5 menit
    15 * 60 * 1000,     // ke-2: 15 menit
    30 * 60 * 1000,     // ke-3: 30 menit
    60 * 60 * 1000      // ke-4 dan seterusnya: 1 jam
]);

const MAX_TRANSIENT_ATTEMPTS = 8;

// Penanda di kolom tv_message supaya job retry bisa menemukan order yang
// sedang menunggu percobaan ulang, dan poller status biasa MELEWATINYA
// (kalau tidak dilewati, poller akan menganggapnya "trx tidak ditemukan"
// lalu menandainya gagal — justru membatalkan retry yang sedang berjalan).
const RETRY_MARKER = "__RETRY_PENDING__";

function normalizeMessage(message) {
    return String(message == null ? "" : message).trim().toLowerCase();
}

// Pola gagal sementara. Ditulis sebagai daftar frasa (bukan regex rumit)
// supaya gampang ditambah saat supplier mengubah kata-katanya.
const TRANSIENT_PATTERNS = Object.freeze([
    "cut off",
    "cutoff",
    "cut-off",
    "sedang proses",
    "silahkan coba kembali",
    "silakan coba kembali",
    "coba beberapa saat",
    "produk sedang gangguan",
    "sedang gangguan",
    "gangguan",
    "gagal dari biller",
    "biller",
    "timeout",
    "timed out",
    "waktu habis",
    "server sibuk",
    "sistem sibuk",
    "sedang maintenance",
    "maintenance",
    "sedang pemeliharaan",
    "pending",
    "sedang diproses"
]);

// Pola gagal permanen. Dicek LEBIH DULU daripada pola transient, karena
// beberapa pesan permanen juga mengandung kata umum seperti "gagal".
const PERMANENT_PATTERNS = Object.freeze([
    "nomor tujuan salah",
    "periksa nomor tujuan",
    "nomor tujuan tidak",
    "nomor salah",
    "nomor tidak valid",
    "nomor tidak terdaftar",
    "tujuan salah",
    "invalid number",
    "invalid destination",
    "region lock",
    "account issues",
    "akun tidak valid",
    "saldo tidak cukup",
    "saldo kurang",
    "insufficient",
    "produk tidak ditemukan",
    "produk tidak ada",
    "produk tidak tersedia",
    "produk sudah tidak aktif",
    "kode produk salah",
    "amount cannot be empty",
    "nominal tidak valid",
    "ref_id sudah",
    "refid sudah",
    "duplicate",
    "sudah pernah"
]);

/**
 * Klasifikasi pesan balasan supplier.
 *
 * @param {string} message pesan dari supplier (error_msg / message)
 * @returns {{kind: string, reason: string, matched: string|null}}
 *          kind: FAILURE_KIND.TRANSIENT | FAILURE_KIND.PERMANENT
 */
function classifyTopupFailure(message) {
    const text = normalizeMessage(message);

    if (!text) {
        // Pesan kosong tidak bisa dipastikan permanen. Perlakukan sebagai
        // sementara supaya masih dicoba ulang — lebih aman daripada langsung
        // menyerah dan memaksa pelanggan minta refund.
        return { kind: FAILURE_KIND.TRANSIENT, reason: "pesan kegagalan kosong", matched: null };
    }

    for (const pattern of PERMANENT_PATTERNS) {
        if (text.includes(pattern)) {
            return { kind: FAILURE_KIND.PERMANENT, reason: pattern, matched: pattern };
        }
    }

    for (const pattern of TRANSIENT_PATTERNS) {
        if (text.includes(pattern)) {
            return { kind: FAILURE_KIND.TRANSIENT, reason: pattern, matched: pattern };
        }
    }

    // Tidak dikenali: anggap sementara. Salah menunda sedikit jauh lebih
    // ringan daripada salah menyerah dan membuat pelanggan kehilangan
    // pesanan yang sebenarnya bisa diselamatkan.
    return { kind: FAILURE_KIND.TRANSIENT, reason: "pesan tidak dikenali", matched: null };
}

function isTransientFailure(message) {
    return classifyTopupFailure(message).kind === FAILURE_KIND.TRANSIENT;
}

function isPermanentFailure(message) {
    return classifyTopupFailure(message).kind === FAILURE_KIND.PERMANENT;
}

/**
 * Jeda sebelum percobaan ulang berikutnya.
 *
 * @param {number} attempt percobaan ke berapa (1 = percobaan ulang pertama)
 * @returns {number} milidetik
 */
function retryDelayMs(attempt) {
    const n = Math.max(1, Math.floor(Number(attempt) || 1));
    if (n <= RETRY_BACKOFF_MS.length) return RETRY_BACKOFF_MS[n - 1];
    return RETRY_BACKOFF_MS[RETRY_BACKOFF_MS.length - 1];
}

/**
 * Apakah order ini masih boleh dicoba ulang?
 *
 * @param {number} attempts jumlah percobaan ulang yang SUDAH dilakukan
 */
function shouldRetry(attempts) {
    return Math.max(0, Math.floor(Number(attempts) || 0)) < MAX_TRANSIENT_ATTEMPTS;
}

function buildRetryMessage(attempt, supplierMessage) {
    return `${RETRY_MARKER} percobaan ${Number(attempt) || 1}/${MAX_TRANSIENT_ATTEMPTS} — ${String(supplierMessage || "").trim()}`;
}

function isRetryPending(tvMessage) {
    return String(tvMessage == null ? "" : tvMessage).startsWith(RETRY_MARKER);
}

function parseRetryAttempt(tvMessage) {
    const match = /percobaan\s+(\d+)\s*\//i.exec(String(tvMessage || ""));
    return match ? Number(match[1]) : 0;
}

module.exports = {
    FAILURE_KIND,
    RETRY_MARKER,
    MAX_TRANSIENT_ATTEMPTS,
    RETRY_BACKOFF_MS,
    classifyTopupFailure,
    isTransientFailure,
    isPermanentFailure,
    retryDelayMs,
    shouldRetry,
    buildRetryMessage,
    isRetryPending,
    parseRetryAttempt
};
