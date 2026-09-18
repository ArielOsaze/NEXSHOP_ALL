/**
 * Endpoint internal untuk SayBot: kirim OTP, dan periksa Turnstile.
 *
 * ── PEMBAGIAN TUGASNYA ──────────────────────────────────────────────────────────────────────────
 *
 * Operator minta OTP tetap "numpang" pengiriman NexShop, dan itu juga satu-satunya jalur yang
 * BERFUNGSI: mailer bawaan Supabase menjawab `429 over_email_send_rate_limit` (terukur), jadi tidak
 * bisa dipakai untuk registrasi produksi. NexShop sudah punya pipa WhatsApp yang jalan.
 *
 *   * SayBot yang membuat kode, menyimpan challenge, dan memeriksanya. Akunnya milik SayBot.
 *   * NexShop HANYA mengantar pesan. NexShop tidak pernah melihat challenge-nya dan tidak bisa
 *     menerima kode atas namanya sendiri.
 *
 * Pemisahan itu penting: kalau NexShop juga yang memutuskan benar/salahnya kode, akun SayBot masih
 * bergantung pada baris di NexShop — persis keterkaitan yang sedang dihapus.
 *
 * ── YANG TIDAK DILAKUKAN DI SINI ────────────────────────────────────────────────────────────────
 *
 * Tidak ada pembuatan akun, tidak ada penyimpanan OTP, tidak ada pencatatan nomor. Endpoint ini
 * hanya meneruskan satu pesan ke satu nomor, lalu melaporkan apakah pengirimannya berhasil — supaya
 * SayBot tahu harus menampilkan "cek WhatsApp kamu" atau "kode belum terkirim".
 */

const { sendUserWhatsApp } = require("../services/userWhatsAppService");
const { toFonntePhone } = require("../utils/phoneNumber");
const { verifyTurnstile, getTurnstileConfig, isTurnstileRequired } = require("../services/turnstileService");

/**
 * POST /api/saybot/otp
 *
 * Body: { phone, otp, name, email, reference }
 *
 * `phone` sudah dinormalkan SayBot ke format `62…`; `toFonntePhone` di sini menormalkan sekali lagi
 * supaya tidak bergantung pada asumsi lintas layanan.
 */
exports.sendOtp = async (req, res) => {
    try {
        const body = req.body || {};
        const phone = toFonntePhone(String(body.phone || ""));
        const otp = typeof body.otp === "string" ? body.otp.trim() : "";

        // Kode yang dikirim harus 6 digit. Kalau bukan, ada yang salah di sisi pemanggil dan
        // pesannya lebih baik tidak dikirim sama sekali daripada mengirim teks kosong ke pengguna.
        if (!phone || !/^\d{6}$/.test(otp)) {
            return res.status(400).json({ success: false, code: "OTP_PAYLOAD_INVALID", message: "Nomor atau kode tidak valid." });
        }

        const delivery = await sendUserWhatsApp(phone, "otp", {
            otp,
            name: typeof body.name === "string" ? body.name : "",
            email: typeof body.email === "string" ? body.email : ""
        });

        if (!delivery || delivery.success !== true) {
            const reason = String(delivery?.reason || "DELIVERY_FAILED");
            /**
             * `disabled_type` / `disabled_globally` = fitur WA dimatikan admin di dashboard NexShop.
             * Itu keputusan konfigurasi, bukan gangguan, jadi statusnya 503 dengan kode yang bisa
             * dibedakan SayBot — supaya pesan ke pengguna tidak menyalahkan nomornya.
             */
            const disabled = reason === "disabled_type" || reason === "disabled_globally";
            return res.status(disabled ? 503 : 502).json({
                success: false,
                code: disabled ? "WHATSAPP_DISABLED" : "DELIVERY_FAILED",
                message: disabled
                    ? "Notifikasi WhatsApp sedang dinonaktifkan."
                    : "Kode verifikasi belum dapat dikirim ke WhatsApp."
            });
        }

        // Tidak pernah mengembalikan kodenya. Log juga tidak mencatatnya.
        return res.json({ success: true, delivered: true });
    } catch (error) {
        console.error("Gagal mengirim OTP SayBot:", error.message);
        return res.status(500).json({ success: false, code: "DELIVERY_FAILED", message: "Kode verifikasi belum dapat dikirim." });
    }
};

/**
 * POST /api/saybot/verify-human
 *
 * Body: { captcha_token }
 *
 * Login SayBot memakai Turnstile, dan SECRET-nya hanya ada di NexShop (disimpan lewat runtime config,
 * bukan di .env). Daripada menyalin secret itu ke SayBot, pemeriksaannya didelegasikan ke sini — satu
 * tempat memegang kuncinya.
 *
 * `required: false` dikembalikan saat Turnstile memang belum dikonfigurasi, supaya deployment tanpa
 * Turnstile tetap bisa login alih-alih mengunci semua orang. Kegagalan lain SELALU dilaporkan gagal:
 * pemeriksa yang tidak bisa dihubungi tidak boleh dibaca sebagai "lolos".
 */
exports.verifyHuman = async (req, res) => {
    try {
        const { secretKey } = await getTurnstileConfig();
        const required = await isTurnstileRequired();

        if (!secretKey) {
            if (!required) return res.json({ success: true, required: false });
            return res.status(503).json({
                success: false,
                required: true,
                code: "TURNSTILE_NOT_CONFIGURED",
                message: "Verifikasi keamanan belum dikonfigurasi."
            });
        }

        const token = typeof req.body?.captcha_token === "string" ? req.body.captcha_token : "";
        // IP asli pengunjung diteruskan SayBot lewat header; dipakai Turnstile untuk menilai risiko.
        const ip = String(req.get("x-forwarded-for") || "").split(",")[0].trim() || req.ip;
        const verification = await verifyTurnstile(token, ip);

        if (verification.ok) return res.json({ success: true, required: true });

        const unavailable = verification.reason === "verification_unavailable";
        return res.status(unavailable ? 503 : 400).json({
            success: false,
            required: true,
            code: unavailable ? "TURNSTILE_UNAVAILABLE" : "TURNSTILE_FAILED",
            message: unavailable
                ? "Verifikasi keamanan belum dapat diperiksa. Coba lagi."
                : "Verifikasi keamanan tidak berhasil. Silakan ulangi tantangannya."
        });
    } catch (error) {
        console.error("Gagal memeriksa Turnstile SayBot:", error.message);
        return res.status(503).json({
            success: false,
            required: true,
            code: "TURNSTILE_UNAVAILABLE",
            message: "Verifikasi keamanan belum dapat diperiksa. Coba lagi."
        });
    }
};
