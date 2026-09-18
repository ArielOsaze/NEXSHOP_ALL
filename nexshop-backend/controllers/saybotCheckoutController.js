const crypto = require("crypto");
const supabase = require("../config/db");
const { createRedirectPayment } = require("../config/ipaymu");
const { normalizePhoneNumber } = require("../utils/phoneNumber");
const { validateEmail } = require("../utils/emailValidation");
const { readIdentityAssertion } = require("../utils/saybotInternalSignature");

const PAYMENT_METHODS = Object.freeze({ qris: "qris", va: "va", banktransfer: "banktransfer", card: "cc" });
const SAYBOT_PRICING_URL = (process.env.SAYBOT_PRICING_URL || "https://saybot.nexshop.cloud/api/pricing").replace(/\/$/, "");
const SAYBOT_FRONTEND_URL = (process.env.SAYBOT_FRONTEND_URL || "https://saybot.nexshop.cloud").replace(/\/$/, "");
const BACKEND_URL = (process.env.BACKEND_URL || "").replace(/\/$/, "");

async function readPublishedPlan(slug) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
        const response = await fetch(SAYBOT_PRICING_URL, { headers: { Accept: "application/json" }, signal: controller.signal });
        if (!response.ok) throw new Error("SAYBOT_PRICING_UNAVAILABLE");
        const payload = await response.json();
        const plan = Array.isArray(payload.plans) ? payload.plans.find((item) => item.slug === slug && item.active === true) : null;
        if (!plan || !Number.isInteger(plan.priceIdr) || plan.priceIdr < 0 || typeof plan.name !== "string") {
            throw new Error("SAYBOT_PLAN_UNAVAILABLE");
        }
        return plan;
    } finally {
        clearTimeout(timeout);
    }
}

exports.entitlement = async (req, res) => {
    try {
        const emailResult = validateEmail(req.query.email);
        const orderId = typeof req.params.id === "string" ? req.params.id.trim() : "";
        if (!emailResult.valid || !/^[A-Za-z0-9_-]{4,80}$/.test(orderId)) {
            return res.status(404).json({ message: "Order tidak ditemukan" });
        }
        const { data: order, error } = await supabase
            .from("orders")
            .select("id, user_id, status, items, recipient_email, paid_at")
            .eq("id", orderId)
            .maybeSingle();
        if (error || !order || String(order.recipient_email || "").trim().toLowerCase() !== emailResult.value) {
            return res.status(404).json({ message: "Order tidak ditemukan" });
        }
        const items = (Array.isArray(order.items) ? order.items : [])
            .filter((item) => typeof item?.id === "string" && /^saybot:[a-z0-9-]{3,80}$/i.test(item.id))
            .map((item) => ({
                slug: item.id.slice("saybot:".length),
                category: typeof item.category === "string" ? item.category.toUpperCase() : "",
                quantity: Number.isInteger(item.qty) ? item.qty : (Number.isInteger(item.quantity) ? item.quantity : 1)
            }));
        return res.json({ id: order.id, status: order.status, paid_at: order.paid_at, items });
    } catch {
        return res.status(500).json({ message: "Server Error" });
    }
};

/**
 * ── SIAPA PEMBELINYA, SETELAH AKUN SAYBOT DIPISAH ───────────────────────────────────────────────
 *
 * Sebelumnya fungsi ini membaca `req.user` dari `authMiddleware`, yang memverifikasi JWT NexShop dan
 * mencocokkannya dengan baris di `public.users`. Akun SayBot sekarang tinggal di Supabase Auth
 * (`auth.users`), jadi tidak ada lagi yang bisa dicari di sini.
 *
 * Gantinya: pernyataan identitas yang ditandatangani SayBot. Tanda tangan atas seluruh body sudah
 * diperiksa middleware sebelum fungsi ini jalan, jadi:
 *
 *   * permintaan ini benar datang dari server SayBot, bukan dari browser;
 *   * email di dalamnya adalah email yang sudah diverifikasi SayBot — SayBot hanya menandatangani akun
 *     yang kodenya sudah dicek.
 *
 * Email yang dipakai SELALU dari pernyataan itu, bukan dari field yang dikirim bebas. Kalau tidak,
 * siapa pun yang punya akun bisa membuat order atas alamat orang lain — padahal entitlement dan klaim
 * LID sama-sama berkunci pada email.
 */
exports.create = async (req, res) => {
    const body = req.body || {};
    const planSlug = typeof body.plan_slug === "string" ? body.plan_slug.trim() : "";
    const paymentMethod = typeof body.payment_method === "string" ? body.payment_method.trim().toLowerCase() : "";
    const name = typeof body.recipient_name === "string" ? body.recipient_name.trim().slice(0, 120) : "";
    const phone = normalizePhoneNumber(String(body.recipient_phone || ""));

    /**
     * ── DUA JALUR SELAMA TRANSISI ───────────────────────────────────────────────────────────────
     *
     * `signature` — dashboard SayBot versi baru: identitas datang dari pernyataan yang ditandatangani,
     * dan tanda tangan atas seluruh body sudah diperiksa middleware.
     *
     * `session` — dashboard versi lama yang masih mengirim token sesi NexShop. Dipakai HANYA selama
     * jeda deploy antara dua layanan, supaya checkout tidak mati di antara keduanya. Jalur ini hilang
     * sendiri begitu dashboard baru live.
     *
     * Dua-duanya menghasilkan bentuk yang sama di bawah: `email` yang sudah terverifikasi.
     */
    let email = "";
    if (req.internalChannel === "session") {
        const sessionEmail = validateEmail(String(req.user?.email || ""));
        if (!sessionEmail.valid) {
            return res.status(401).json({
                success: false,
                code: "SESSION_EMAIL_INVALID",
                message: "Sesi akun tidak valid. Silakan login kembali."
            });
        }
        email = sessionEmail.value;
    } else {
        const identity = readIdentityAssertion(body.identity_assertion);
        if (!identity) {
            // 401, bukan 400: yang kurang adalah bukti identitas, bukan bentuk datanya.
            return res.status(401).json({
                success: false,
                code: "IDENTITY_ASSERTION_INVALID",
                message: "Sesi akun tidak valid atau sudah kedaluwarsa. Silakan login kembali."
            });
        }
        const asserted = validateEmail(identity.email);
        if (!asserted.valid) {
            return res.status(401).json({ success: false, code: "IDENTITY_ASSERTION_INVALID", message: "Identitas pembeli tidak valid." });
        }
        email = asserted.value;
    }

    if (!/^[a-z0-9-]{3,80}$/.test(planSlug) || !PAYMENT_METHODS[paymentMethod]) {
        return res.status(400).json({ success: false, message: "Paket atau metode pembayaran tidak valid." });
    }
    if (!name || !phone) {
        return res.status(400).json({ success: false, message: "Nama dan nomor WhatsApp wajib valid." });
    }
    /**
     * Kalau field email ikut dikirim, isinya harus sama dengan identitas yang sudah diverifikasi. Ini
     * menutup jalur di mana pemanggil mengira bisa memilih email lain, dan membuat ketidakcocokan
     * terlihat sebagai kesalahan yang jelas alih-alih diam-diam diabaikan.
     */
    if (typeof body.recipient_email === "string" && body.recipient_email.trim()) {
        const posted = validateEmail(body.recipient_email);
        if (!posted.valid || posted.value !== email) {
            return res.status(403).json({
                success: false,
                code: "EMAIL_MISMATCH",
                message: "Email checkout harus sama dengan email akun yang sedang login."
            });
        }
    }
    if (!BACKEND_URL) {
        return res.status(503).json({ success: false, message: "Payment gateway belum dikonfigurasi." });
    }

    let plan;
    try {
        plan = await readPublishedPlan(planSlug);
    } catch (error) {
        const code = error.name === "AbortError" ? "SAYBOT_PRICING_TIMEOUT" : error.message;
        return res.status(503).json({ success: false, code, message: "Detail paket SayBot belum dapat dibaca. Coba lagi." });
    }

    const orderId = "SB" + crypto.randomBytes(12).toString("hex").toUpperCase();
    const items = [{ id: `saybot:${plan.slug}`, name: String(plan.name).slice(0, 80), quantity: 1, category: plan.category }];
    const total = plan.priceIdr;
    /**
     * `user_id` sengaja dibiarkan null pada jalur `signature`.
     *
     * Kolomnya bertipe `bigint references public.users(id)`. Akun SayBot tidak ada di tabel itu lagi,
     * jadi tidak ada id yang sah untuk diisi — dan memaksakan id tebakan akan menautkan order ke akun
     * NexShop milik orang lain. Identitas pembelinya tetap utuh lewat `recipient_email`, yang dipakai
     * oleh entitlement dan klaim LID.
     *
     * Pada jalur `session` (transisi) id-nya masih sah, jadi tetap diisi supaya riwayat order lama
     * tidak kehilangan kaitannya.
     */
    const ownerId = req.internalChannel === "session" ? (req.user?.id ?? null) : null;
    const { error: insertError } = await supabase.from("orders").insert([{
        id: orderId,
        user_id: ownerId,
        recipient_name: name,
        recipient_email: email,
        recipient_phone: phone,
        payment_method: paymentMethod,
        payment_provider: "ipaymu",
        items,
        subtotal: total,
        discount_amount: 0,
        total,
        status: "pending"
    }]);
    if (insertError) return res.status(500).json({ success: false, message: "Gagal membuat order pembayaran." });

    try {
        const payment = await createRedirectPayment({
            referenceId: orderId,
            itemDetails: [{ name: `SayBot ${plan.name}`, price: total, quantity: 1 }],
            buyerName: name,
            buyerEmail: email,
            buyerPhone: phone,
            returnUrl: `${SAYBOT_FRONTEND_URL}/payment?plan=${encodeURIComponent(plan.slug)}&order=${orderId}&status=success`,
            cancelUrl: `${SAYBOT_FRONTEND_URL}/payment?plan=${encodeURIComponent(plan.slug)}&order=${orderId}&status=cancel`,
            notifyUrl: `${BACKEND_URL}/api/orders/notification`,
            paymentMethod: PAYMENT_METHODS[paymentMethod],
            paymentChannel: typeof body.payment_channel === "string" ? body.payment_channel.slice(0, 30) : undefined
        });
        await supabase.from("orders").update({ payment_url: payment.paymentUrl, ipaymu_session_id: payment.sessionId, payment_flow: "redirect" }).eq("id", orderId);
        return res.status(201).json({ success: true, orderId, paymentUrl: payment.paymentUrl });
    } catch {
        await supabase.from("orders").update({ status: "failed" }).eq("id", orderId);
        return res.status(502).json({ success: false, message: "Payment gateway gagal membuat halaman pembayaran." });
    }
};
