/**
 * Ulangi operasi Supabase Storage yang gagal karena gangguan JARINGAN.
 *
 * KENAPA FILE INI ADA (diukur, bukan dugaan)
 *   Log backend berisi 1017 `ConnectTimeoutError` ke edge Cloudflare milik Supabase
 *   (`104.18.38.10:443`, `172.64.149.246:443`, timeout 10000ms). Dari kotak yang sama,
 *   25 koneksi berturut-turut BERHASIL dalam 38-63ms, dan `curl` normal 0.3 detik.
 *   Artinya jaringannya biasanya sehat dan sesekali sangat buruk.
 *
 *   Jalur upload tidak punya percobaan ulang sama sekali: satu gangguan 10 detik
 *   langsung jadi "Terjadi kesalahan pada server" (500) di layar admin. Tiga
 *   percobaan manual berturut-turut (21:32, 21:33, 21:35) semuanya gagal karena
 *   gangguan itu berlangsung beberapa menit.
 *
 * APA YANG **TIDAK** DIULANG
 *   Jawaban pasti dari server tujuan: bucket salah, file ditolak, duplikat. Semuanya
 *   akan gagal sama persis di percobaan berikutnya, jadi mengulanginya cuma menunda
 *   pesan error yang sama. Hanya kegagalan transport dan 5xx yang diulang.
 *
 * ONGKOS WAKTU
 *   3 percobaan (1 awal + 2 ulangan) dengan jeda 500ms lalu 1500ms. Kalau jaringannya
 *   benar-benar mati, kasus terburuknya sekitar 32 detik (3 x timeout 10 detik + jeda)
 *   sebelum menyerah dengan pesan yang jelas. Kalau cuma blip, percobaan kedua
 *   biasanya langsung berhasil dalam ~50ms.
 */

// 5xx = server tujuan sedang bermasalah (layak diulang).
// 408/429 = timeout & rate limit (layak diulang).
// 4xx lain TIDAK diulang.
const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);

// Kode transport dari undici/Node yang menandakan masalah koneksi,
// bukan masalah isi permintaan.
const TRANSIENT_CODES = new Set([
    "ECONNRESET",
    "ECONNREFUSED",
    "ETIMEDOUT",
    "EPIPE",
    "EAI_AGAIN",
    "UND_ERR_CONNECT_TIMEOUT",
    "UND_ERR_SOCKET",
    "UND_ERR_HEADERS_TIMEOUT",
    "UND_ERR_BODY_TIMEOUT"
]);

const TRANSIENT_MESSAGE = /fetch failed|connect timeout|socket hang up|network error|other side closed|terminated/i;

const RETRY_DELAYS_MS = [500, 1500];

/**
 * Apakah error ini layak dicoba ulang?
 *
 * Error Supabase bersarang: StorageUnknownError -> TypeError("fetch failed") -> cause.
 * Jadi rantai `cause`/`originalError` ditelusuri, bukan hanya error terluarnya.
 */
function isTransientStorageError(error) {
    for (let cursor = error, depth = 0; cursor && depth < 5; depth++) {
        if (RETRYABLE_STATUS.has(cursor.status) || RETRYABLE_STATUS.has(cursor.statusCode)) return true;
        if (TRANSIENT_CODES.has(cursor.code)) return true;
        if (TRANSIENT_MESSAGE.test(String(cursor.message || ""))) return true;
        cursor = cursor.cause || cursor.originalError;
    }
    return false;
}

/**
 * Jalankan `operation()`, ulangi hanya kalau gagalnya bersifat sementara.
 * Error terakhir dilempar ulang supaya pemanggil tetap bisa membedakan jenisnya.
 */
async function withStorageRetry(label, operation, delays = RETRY_DELAYS_MS) {
    let lastError;

    for (let attempt = 0; attempt <= delays.length; attempt++) {
        try {
            return await operation();
        } catch (error) {
            lastError = error;

            if (!isTransientStorageError(error) || attempt === delays.length) break;

            console.warn(
                `${label}: percobaan ${attempt + 1} gagal (${error.message}), ` +
                `ulangi dalam ${delays[attempt]}ms`
            );
            await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
        }
    }

    throw lastError;
}

module.exports = {
    withStorageRetry,
    isTransientStorageError,
    RETRY_DELAYS_MS
};
