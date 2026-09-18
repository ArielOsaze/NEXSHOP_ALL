/**
 * Verifikasi tanda tangan permintaan yang datang dari server SayBot.
 *
 * ── KENAPA PERLU TANDA TANGAN ───────────────────────────────────────────────────────────────────
 *
 * Ada dua hal yang SayBot minta ke NexShop dan tidak bisa dikerjakan sendiri:
 *
 *   1. mengirim kode verifikasi lewat pipa WhatsApp yang sudah jalan;
 *   2. membuat order pembayaran (gateway iPaymu dan tabel `orders` ada di sini).
 *
 * Keduanya panggilan server-ke-server tanpa sesi pengguna. Kalau hanya memakai header statis
 * (`X-Api-Key`), satu kebocoran langsung berarti siapa pun bisa mengirim kode ke nomor sembarang atas
 * biaya NexShop, atau membuat order. Tanda tangan atas isi body + timestamp membuat request yang
 * direkam tidak berguna setelah beberapa menit, dan isinya tidak bisa diubah di tengah jalan.
 *
 * Skemanya sama dengan Stripe (`t=<unix>,v1=<hex>`) supaya gampang diperiksa dari sisi mana pun:
 *
 *   payload ditandatangani = `${timestamp}.${rawBody}`
 *   tanda tangan           = HMAC-SHA256(secret, payload), hex huruf kecil
 *
 * Timestamp ikut ditandatangani, jadi tidak bisa dipakai ulang dengan timestamp baru.
 */

const crypto = require("crypto");

const INTERNAL_SIGNATURE_HEADER = "x-saybot-signature";
const TIMESTAMP_TOLERANCE_SECONDS = 300;

function secret() {
    return String(process.env.SAYBOT_INTERNAL_SECRET || "").trim();
}

function configured() {
    return secret().length >= 32;
}

/**
 * Baca body mentah untuk ditandatangani.
 *
 * Express sudah mem-parse body menjadi objek, dan `JSON.stringify` ulang TIDAK selalu menghasilkan
 * byte yang sama (urutan key, spasi, angka). Tanda tangan dihitung atas byte asli, jadi yang dipakai
 * adalah salinan mentah yang disalin `server.js` lewat opsi `verify` milik `express.json()`.
 *
 * Tidak ada middleware yang membaca stream di sini: `express.json()` global sudah berjalan lebih dulu
 * dan menghabiskan stream-nya, jadi handler semacam itu tidak akan pernah menerima data — dan karena
 * `end` juga tidak menyala, request-nya menggantung tanpa balasan.
 */
/**
 * Hitung hex HMAC-nya saja.
 *
 * Dipakai internal oleh `sign()` dan `verify()`. Sengaja tidak diekspor supaya tidak ada pemanggil
 * yang mengirim hex mentah sebagai header — itu kesalahan yang pernah terjadi: `sign()` mengembalikan
 * hex polos sementara sisi SayBot mengirim `t=<unix>,v1=<hex>`, jadi setiap permintaan ditolak
 * `malformed` walau kedua sisi memakai secret yang sama dan algoritma yang sama.
 */
function computeSignature(timestampSeconds, rawBody) {
    return crypto.createHmac("sha256", secret()).update(`${timestampSeconds}.${rawBody}`).digest("hex");
}

/**
 * Tanda tangani sebuah body dan kembalikan NILAI HEADER yang siap dikirim.
 *
 * Bentuknya sama persis dengan `signInternalRequest` di sisi SayBot (`t=<unix>,v1=<hex>`), sehingga
 * kedua layanan memakai satu format. Fungsi ini ada terutama supaya kontrak bisa menguji kedua sisi
 * dengan implementasi aslinya, bukan salinan.
 */
function sign(timestampSeconds, rawBody) {
    const timestamp = Number.isFinite(timestampSeconds) ? timestampSeconds : Math.floor(Date.now() / 1000);
    return `t=${timestamp},v1=${computeSignature(timestamp, rawBody)}`;
}

/**
 * Verifikasi tanda tangan.
 *
 * `nowSeconds` WAJIB punya nilai default. Tanpa itu, pemanggil yang hanya memberi dua argumen membuat
 * `Math.abs(undefined - timestamp)` menjadi `NaN`, dan `NaN > 300` bernilai `false` — artinya
 * pemeriksaan jendela waktu DILEWATI sepenuhnya dan request lama diterima kembali. Kontrak menangkap
 * ini: `verify(header, body)` mengembalikan `ok: true` untuk tanda tangan berumur 10 menit.
 *
 * `nowSeconds` bisa diisi supaya pengujian dapat membuktikan jendelanya benar-benar menolak.
 */
function verify(header, rawBody, nowSeconds = Math.floor(Date.now() / 1000)) {
    if (!configured()) return { ok: false, reason: "not_configured" };
    if (typeof header !== "string" || !header) return { ok: false, reason: "malformed" };

    const parts = header.split(",");
    const timestampPart = parts.find((part) => part.startsWith("t="));
    const signaturePart = parts.find((part) => part.startsWith("v1="));
    if (!timestampPart || !signaturePart) return { ok: false, reason: "malformed" };

    const timestamp = Number(timestampPart.slice(2));
    const provided = signaturePart.slice(3);
    if (!Number.isFinite(timestamp) || !/^[0-9a-f]{64}$/i.test(provided)) {
        return { ok: false, reason: "malformed" };
    }

    // Jendela waktu diperiksa SEBELUM tanda tangan: replay request lama ditolak di sini tanpa
    // menghabiskan hash, dan tanda tangan yang benar atas timestamp basi tetap ditolak.
    if (Math.abs(nowSeconds - timestamp) > TIMESTAMP_TOLERANCE_SECONDS) {
        return { ok: false, reason: "stale" };
    }

    const expected = computeSignature(timestamp, rawBody);
    const a = Buffer.from(expected, "utf8");
    const b = Buffer.from(provided.toLowerCase(), "utf8");
    if (a.length !== b.length) return { ok: false, reason: "mismatch" };
    return crypto.timingSafeEqual(a, b) ? { ok: true } : { ok: false, reason: "mismatch" };
}

function requireInternalSignature(req, res, next) {
    const rawBody = typeof req.rawBody === "string" ? req.rawBody : "";
    const outcome = verify(req.get(INTERNAL_SIGNATURE_HEADER), rawBody, Math.floor(Date.now() / 1000));
    if (outcome.ok) return next();

    const status = outcome.reason === "not_configured" ? 503 : 401;
    const message = outcome.reason === "not_configured"
        ? "Kanal internal belum dikonfigurasi."
        : "Permintaan internal tidak sah.";
    return res.status(status).json({ success: false, code: `INTERNAL_${outcome.reason.toUpperCase()}`, message });
}

/**
 * ── MASA TRANSISI: TERIMA TANDA TANGAN ATAU TOKEN SESI LAMA ─────────────────────────────────────
 *
 * Dipakai hanya oleh `/checkout`, dan hanya sampai dashboard SayBot versi baru benar-benar live.
 *
 * Alasannya soal urutan deploy. Setelah akun SayBot pindah ke Supabase Auth, dashboard mengirim
 * pernyataan identitas yang ditandatangani. Tapi NexShop dan dashboard di-deploy terpisah, jadi selalu
 * ada jeda beberapa menit di antaranya. Tanpa jalur cadangan ini, jeda itu berarti checkout mati:
 *
 *   * NexShop lebih dulu  -> dashboard lama masih mengirim token sesi, dan token itu ditolak;
 *   * dashboard lebih dulu -> NexShop belum punya rute bertanda tangan, permintaannya ditolak.
 *
 * Dengan jalur cadangan, urutan mana pun aman. Jalur token sesi ini bisa dihapus setelah dashboard
 * baru terpasang dan terverifikasi — dan memang harus dihapus, karena tujuan pemisahan ini justru
 * menghilangkan ketergantungan pada akun NexShop.
 *
 * `req.internalChannel` mencatat jalur mana yang dipakai, supaya controller tahu harus membaca
 * identitas dari mana — dan supaya pemakaian jalur lama bisa dilihat di log selama transisi.
 */
function acceptSignatureOrSession(req, res, next) {
    const rawBody = typeof req.rawBody === "string" ? req.rawBody : "";
    const outcome = verify(req.get(INTERNAL_SIGNATURE_HEADER), rawBody, Math.floor(Date.now() / 1000));
    if (outcome.ok) {
        req.internalChannel = "signature";
        return next();
    }

    // Tanpa tanda tangan: coba token sesi NexShop yang dipakai dashboard sebelum pemisahan akun.
    req.internalChannel = "session";
    return require("../middleware/authMiddleware")(req, res, next);
}

/**
 * Baca pernyataan identitas yang ditandatangani SayBot.
 *
 * Setelah pemisahan auth, akun SayBot tidak ada lagi di `public.users`, jadi NexShop tidak bisa
 * mencari pembelinya. Yang dipakai adalah pernyataan ini — dan pernyataan ini hanya pernah dibuat
 * SayBot dari akun yang kodenya sudah diverifikasi.
 *
 * `exp` ada DI DALAM isi yang ditandatangani, jadi masa berlakunya pendek walaupun request-nya
 * diulang beberapa menit kemudian.
 */
function readIdentityAssertion(value, nowSeconds = Math.floor(Date.now() / 1000)) {
    try {
        const parsed = JSON.parse(Buffer.from(String(value || ""), "base64url").toString("utf8"));
        if (!parsed || typeof parsed.email !== "string" || !parsed.email) return null;
        if (!Number.isFinite(Number(parsed.exp)) || Number(parsed.exp) <= nowSeconds) return null;
        // `iat` di masa depan yang jauh berarti jam pengirim ngawur atau isinya dipalsukan.
        if (Number(parsed.iat) > nowSeconds + TIMESTAMP_TOLERANCE_SECONDS) return null;
        return {
            email: String(parsed.email).trim().toLowerCase(),
            phone: typeof parsed.phone === "string" ? parsed.phone : "",
            name: typeof parsed.name === "string" ? parsed.name : "",
            iat: Number(parsed.iat) || 0,
            exp: Number(parsed.exp) || 0
        };
    } catch (_) {
        return null;
    }
}

module.exports = {
    INTERNAL_SIGNATURE_HEADER,
    TIMESTAMP_TOLERANCE_SECONDS,
    configured,
    sign,
    verify,
    requireInternalSignature,
    acceptSignatureOrSession,
    readIdentityAssertion
};
