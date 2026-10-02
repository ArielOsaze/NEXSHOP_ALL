const supabase = require("../config/db");
const crypto = require("crypto");
const { createRedirectPayment, checkTransactionStatus, createDirectPayment, isDirectPaymentMethod } = require("../config/ipaymu");
const { validatePromoCode, incrementUsage } = require("./promoCodeController");
const { buildDiscountedIpaymuItems } = require("../utils/promoDiscountSplit");
const { notify } = require("../config/notify");
const { sendOrderInvoiceEmail } = require("../config/mailer");
const { sendTelegramNotification } = require("../config/telegram");
const { sendWhatsAppNotification } = require("../config/whatsapp");
const { sendUserWhatsApp } = require("../services/userWhatsAppService");
const { processNotificationEvent } = require("../services/notificationDeliveryService");
const { performAdminOrderAction } = require("../services/adminOrderActionService");
const { cariCheckoutProdukPending, responsCheckoutPending } = require("../services/pendingCheckoutService");
const { normalizePhoneNumber } = require("../utils/phoneNumber");
const { getCheckoutIdentity } = require("../services/userProfileService");
const { validateEmail } = require("../utils/emailValidation");
const { parseOrderMode, ORDER_MODES, isTestOrder, canUseTestMode, stripTestOrders } = require("../utils/orderMode");
const { recordTestOrderAudit, readRecentTestAudit } = require("../services/orderAuditService");
const { verifyAuditChain } = require("../utils/orderTestAudit");
const { isMissingOrderModeColumn, readOrderMode, withOrderMode } = require("../services/orderModeService");
const { getOwnerEmails } = require("../services/ownerService");

const IPAYMU_PAYMENT_METHODS = Object.freeze({
    qris: "qris",
    va: "va",
    banktransfer: "banktransfer",
    card: "cc"
});

// URL frontend/backend dipakai buat returnUrl/cancelUrl/notifyUrl iPaymu.
// Isi FRONTEND_URL dan BACKEND_URL di .env (lihat .env.example).
const FRONTEND_URL = (process.env.FRONTEND_URL || "").replace(/\/$/, "");
const BACKEND_URL = (process.env.BACKEND_URL || "").replace(/\/$/, "");
const SAYBOT_LID_CLAIM_URL = (process.env.SAYBOT_LID_CLAIM_URL || `${process.env.SAYBOT_FRONTEND_URL || "https://saybot.nexshop.cloud"}/api/lids/claim`).replace(/\/$/, "");

async function fulfillSaybotLidOrder(order) {
    const items = Array.isArray(order?.items) ? order.items : [];
    const isLidOrder = items.some((item) => typeof item?.id === "string" && /^saybot:[a-z0-9-]{3,80}$/i.test(item.id) && String(item.category || "").toUpperCase() === "LID");
    if (!isLidOrder || !order?.id || !order?.recipient_email) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
        const response = await fetch(SAYBOT_LID_CLAIM_URL, {
            method: "POST",
            headers: { "Accept": "application/json", "Content-Type": "application/json" },
            body: JSON.stringify({ orderId: order.id, email: order.recipient_email }),
            signal: controller.signal
        });
        if (!response.ok) console.log(`SayBot LID fulfillment returned HTTP ${response.status} for order ${order.id}`);
    } catch (error) {
        console.log(`SayBot LID fulfillment unavailable for order ${order.id}:`, error.name === "AbortError" ? "timeout" : error.message);
    } finally {
        clearTimeout(timeout);
    }
}

function rupiahLog(n) {
    return "Rp" + Number(n).toLocaleString("id-ID");
}

exports.create = async (req, res) => {
    let { recipient_name, recipient_email, recipient_phone, items, payment_method, payment_channel } = req.body;
    // req.user bisa null (guest checkout) berkat optionalAuthMiddleware
    const userId = req.user ? req.user.id : null;

    // ===========================================================
    // MODE PESANAN (live vs test)
    //
    // Jalur test HANYA untuk pemilik toko (role `admin` + email di
    // NEXSHOP_OWNER_EMAILS, diverifikasi ulang ke database oleh
    // ownerTestModeGate di route). Order test tidak menyentuh iPaymu,
    // tidak mengirim notifikasi apa pun, tidak muncul di laporan/publik,
    // dan tetap menulis JEJAK AUDIT (hash chain).
    // ===========================================================
    const orderMode = parseOrderMode(req.body.order_mode);
    if (orderMode === null) {
        return res.status(400).json({ code: "ORDER_MODE_INVALID", message: "Nilai order_mode tidak valid." });
    }
    const isTestMode = orderMode === ORDER_MODES.TEST;

    if (isTestMode) {
        if (!req.testOrderOwner) {
            return res.status(403).json({ code: "TEST_MODE_FORBIDDEN", message: "Mode test order hanya untuk pemilik toko." });
        }
        if (!userId) {
            return res.status(401).json({ code: "TEST_MODE_LOGIN_REQUIRED", message: "Mode test order hanya tersedia untuk pemilik toko yang login." });
        }
        // iPaymu hanya paham empat metode di atas. Mode test memakai
        // sentinel internal supaya tidak pernah menyerempet daftar metode
        // pembayaran nyata (dan supaya jelas di audit log bahwa order ini
        // tidak melewati payment gateway).
        payment_method = "test";
    }

    if ((!userId && (!recipient_name || !recipient_email || !recipient_phone)) || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ message: "Data pesanan tidak lengkap" });
    }
    const emailResult = validateEmail(recipient_email);
    if (!userId && !emailResult.valid) {
        return res.status(400).json({ code: "EMAIL_INVALID", message: emailResult.message });
    }
    if (!userId) recipient_email = emailResult.value;

    // Nomor HP WAJIB nyata & unik per pembeli -- kalau kosong/default sebelumnya
    // (fallback "08123456789" di ipaymu.js) iPaymu Direct Payment (QRIS/VA)
    // nolak transaksi dengan "Suspicious buyer" karena nomor yang sama
    // dipakai berulang di banyak transaksi berbeda.
    let normalizedPhone = userId ? "" : normalizePhoneNumber(String(recipient_phone || ""));
    if (!userId && !normalizedPhone) {
        return res.status(400).json({ message: "Nomor HP tidak valid (contoh: 08... atau 628...)" });
    }

    // Validasi metode pembayaran dilewati di mode test: tidak ada gateway
    // yang dipanggil, jadi metode iPaymu tidak relevan.
    const normalizedPaymentMethod = String(payment_method || "").trim().toLowerCase();
    const ipaymuPaymentMethod = IPAYMU_PAYMENT_METHODS[normalizedPaymentMethod];
    if (!isTestMode && !ipaymuPaymentMethod) {
        return res.status(400).json({ message: "Pilih metode pembayaran terlebih dahulu" });
    }

    try {
        if (userId) {
            const checkoutProfile = await getCheckoutIdentity(userId);
            if (checkoutProfile.error === "PHONE_ONBOARDING_REQUIRED") {
                return res.status(403).json({ code: "PHONE_ONBOARDING_REQUIRED", message: "Verifikasi nomor WhatsApp di profil terlebih dahulu sebelum checkout." });
            }
            if (checkoutProfile.error) return res.status(401).json({ message: "Sesi akun tidak valid." });
            // Identitas akun login selalu dari profil database, bukan body browser.
            recipient_name = checkoutProfile.identity.name;
            recipient_email = checkoutProfile.identity.email;
            recipient_phone = checkoutProfile.identity.phone;
            normalizedPhone = checkoutProfile.identity.phone;
        }
        // Ambil harga produk langsung dari database kita sendiri — JANGAN percaya
        // `total`/harga yang dikirim dari frontend, karena itu bisa dimanipulasi
        // di browser.
        // transaksi kalau gross_amount tidak sama dengan total item_details.
        const ids = items.map((i) => i.id);
        const { data: products, error: prodErr } = await supabase
            .from("products")
            .select("id, name, price")
            .in("id", ids);

        if (prodErr) {
            console.log(prodErr);
            return res.status(500).json({ message: "Gagal mengambil data produk" });
        }

        let item_details;
        try {
            item_details = items.map((item) => {
                const p = products.find((x) => x.id === item.id);
                if (!p) throw new Error(`Produk id ${item.id} tidak ditemukan`);
                // Wajib integer & dalam batas wajar -- sebelumnya cuma dicek
                // `> 0`, jadi qty desimal (mis. 0.5) atau angka raksasa
                // (mis. 999999999) bisa lolos dan bikin subtotal/total jadi
                // aneh (desimal) atau berpotensi dipakai buat spam order.
                if (!Number.isInteger(item.qty) || item.qty <= 0 || item.qty > 100) {
                    throw new Error(`Jumlah produk tidak valid`);
                }
                return {
                    id: String(p.id),
                    name: p.name.slice(0, 80),
                    price: p.price,
                    quantity: item.qty
                };
            });
        } catch (e) {
            return res.status(400).json({ message: e.message });
        }

        // Akun login tidak boleh membuat invoice baru untuk produk yang sama
        // selama invoice sebelumnya masih berstatus pending. Validasi ada di
        // server supaya tetap berlaku dari tab/perangkat lain.
        // Mode test dilewati: uji coba checkout justru sering mengulang
        // produk yang sama, dan order test tidak menahan stok apa pun.
        if (userId && !isTestMode) {
            const pendingOrder = await cariCheckoutProdukPending(supabase, userId, ids);
            if (pendingOrder) {
                const namaProduk = item_details
                    .filter((item) => pendingOrder.product_ids.includes(String(item.id)))
                    .map((item) => item.name)
                    .join(", ");
                return res.status(409).json(responsCheckoutPending(pendingOrder, namaProduk));
            }
        }

        const subtotal = item_details.reduce((sum, i) => sum + i.price * i.quantity, 0);
        // ID dipakai untuk tracking guest yang bersifat publik. randomBytes
        // memberi 96 bit entropy, sehingga tidak dapat ditebak dari waktu
        // checkout seperti ID berbasis timestamp sebelumnya.
        const orderId = "NX" + crypto.randomBytes(12).toString("hex").toUpperCase();

        // Validasi ulang kode promo DI SERVER — jangan pernah percaya angka
        // diskon yang dikirim dari frontend, itu bisa dimanipulasi di browser.
        const { promo_code } = req.body;
        let discountAmount = 0;
        let appliedPromoCode = null;

        if (promo_code) {
            const promoResult = await validatePromoCode(promo_code, item_details, recipient_email);
            if (!promoResult.valid) {
                return res.status(400).json({ message: promoResult.message });
            }
            discountAmount = promoResult.discount;
            appliedPromoCode = promoResult.promo.code;
        }

        const total = Math.max(subtotal - discountAmount, 0);

        // iPaymu menjumlahkan price*qty dari array product/price/qty sebagai
        // total tagihan. Diskon TIDAK dikirim sebagai item harga negatif
        // (pernah bikin returnUrl macet, gak balik ke web) — disebar
        // proporsional ke tiap item supaya semua harga tetap >= 0 tapi
        // totalnya tetap sama persis dengan subtotal - diskon.
        const ipaymuItems = buildDiscountedIpaymuItems(item_details, discountAmount);

        // Simpan order dulu dengan status pending, sebelum minta payment URL ke iPaymu
        const insertRow = {
            id: orderId,
            user_id: userId,
            recipient_name,
            recipient_email,
            recipient_phone: normalizedPhone,
            payment_method: normalizedPaymentMethod,
            items,
            subtotal,
            discount_amount: discountAmount,
            promo_code: appliedPromoCode,
            total,
            status: "pending",
            order_mode: orderMode
        };

        let { error: insertErr } = await supabase.from("orders").insert([insertRow]);

        // Deployment yang belum menjalankan migration 035 tidak punya kolom
        // order_mode. Order LIVE tetap boleh lanjut dengan perilaku lama,
        // tetapi order TEST DITOLAK: tanpa kolom penanda, order test akan
        // terlihat persis seperti transaksi nyata — itu justru keadaan yang
        // tidak boleh terjadi.
        if (insertErr && isMissingOrderModeColumn(insertErr)) {
            if (isTestMode) {
                return res.status(503).json({
                    code: "ORDER_TEST_MODE_NOT_SETUP",
                    message: "Mode test order belum siap. Jalankan migrations/035_create_order_test_mode.sql di Supabase SQL Editor."
                });
            }
            const { order_mode: _omitMode, ...liveRow } = insertRow;
            const retry = await supabase.from("orders").insert([liveRow]);
            insertErr = retry.error;
        }

        if (insertErr) {
            console.log(insertErr);
            return res.status(500).json({ message: "Gagal membuat pesanan" });
        }

        // ===========================================================
        // JALUR TEST ORDER — berhenti di sini.
        //
        // Tidak ada panggilan iPaymu, tidak ada notifikasi (admin, Telegram,
        // WhatsApp pembeli, maupun event notifikasi), dan tidak ada
        // perubahan status otomatis. Satu-satunya tulisan tambahan adalah
        // JEJAK AUDIT ber-hash-chain, supaya aksi ini tetap bisa
        // dipertanggungjawabkan meski tidak muncul di daftar operasional.
        // ===========================================================
        if (isTestMode) {
            await recordTestOrderAudit({
                orderId,
                action: "test_order_created",
                actorUserId: req.testOrderOwner.id,
                actorEmail: req.testOrderOwner.email,
                detail: {
                    items: item_details.map((item) => ({ id: item.id, qty: item.quantity, price: item.price })),
                    subtotal,
                    discount_amount: discountAmount,
                    promo_code: appliedPromoCode,
                    total
                }
            });

            return res.status(201).json({
                message: "Test order berhasil dibuat",
                orderId,
                flow: "test",
                orderMode: ORDER_MODES.TEST,
                note: "Test order tidak melewati payment gateway, tidak mengirim notifikasi, dan tidak masuk laporan. Tandai lunas lewat aksi test order di dashboard."
            });
        }

        // Buat transaksi iPaymu, tentukan apakah Direct atau Redirect flow
        let isDirect = isDirectPaymentMethod(normalizedPaymentMethod);

        let payment;
        try {
            if (isDirect) {
                try {
                    payment = await createDirectPayment({
                        referenceId: orderId,
                        amount: total,
                        buyerName: recipient_name,
                        buyerEmail: recipient_email,
                        buyerPhone: normalizedPhone,
                        paymentMethod: ipaymuPaymentMethod,
                        paymentChannel: payment_channel,
                        notifyUrl: `${BACKEND_URL}/api/orders/notification`
                    });
                } catch (directErr) {
                    console.log(
                        directErr.isTimeout
                            ? `Direct payment TIMEOUT (kemungkinan IP VPS belum di-whitelist iPaymu Direct Payment), fallback ke redirect: ${directErr.message}`
                            : "Direct payment failed (IP whitelist/channel error), falling back to redirect:",
                        directErr.ipaymuResponse || directErr.message
                    );
                    notify(
                        "order",
                        `⚠️ Fallback direct→redirect utk order ${orderId}: ${
                            directErr.isTimeout
                                ? "TIMEOUT (kemungkinan IP VPS belum di-whitelist iPaymu Direct Payment)"
                                : ((directErr.ipaymuResponse && directErr.ipaymuResponse.Message) || directErr.message || "unknown error")
                        }`
                    );
                    isDirect = false;
                }
            }

            if (!isDirect) {
                payment = await createRedirectPayment({
                    referenceId: orderId,
                    itemDetails: ipaymuItems,
                    buyerName: recipient_name,
                    buyerEmail: recipient_email,
                    buyerPhone: normalizedPhone,
                    returnUrl: `${FRONTEND_URL}/#/payment-status?order=${orderId}&status=success`,
                    cancelUrl: `${FRONTEND_URL}/#/payment-status?order=${orderId}&status=cancel`,
                    notifyUrl: `${BACKEND_URL}/api/orders/notification`,
                    paymentMethod: ipaymuPaymentMethod
                });
            }
        } catch (ipaymuErr) {
            console.log("iPaymu error:", ipaymuErr.ipaymuResponse || ipaymuErr.message);
            // order sudah kepalang tercatat, tandai gagal biar gak nggantung di "pending"
            await supabase.from("orders").update({ status: "failed" }).eq("id", orderId);
            return res.status(500).json({ message: "Gagal membuat transaksi pembayaran" });
        }

        // simpan hasil pembayaran (session id / trx id)
        const updatePayload = isDirect 
            ? {
                ipaymu_trx_id: payment.transactionId,
                payment_no: payment.paymentNo,
                qr_content: payment.qrContent,
                payment_expired: payment.expired,
                payment_flow: "direct"
              }
            : {
                ipaymu_session_id: payment.sessionId,
                payment_url: payment.paymentUrl,
                payment_flow: "redirect"
              };

        await supabase
            .from("orders")
            .update(updatePayload)
            .eq("id", orderId);

        notify("order", `🛒 Pesanan baru ${orderId} dari ${recipient_name} senilai ${rupiahLog(total)}`);

        if (isDirect) {
            // Nominal yang WAJIB ditampilkan ke pembeli adalah yang beneran
            // ke-encode di QR/VA dari iPaymu (payment.amount) -- itu bisa
            // beda dari `total` kita kalau skema fee di akun iPaymu nge-bebanin
            // biaya admin ke pembeli. Fallback ke total+fee (BUKAN total polos)
            // kalau iPaymu gak balikin field Amount-nya.
            const displayAmount = payment.amount || (total + (payment.fee || 0));
            
            sendUserWhatsApp(normalizedPhone, "pending", { name: recipient_name, email: recipient_email, order_id: orderId, total: rupiahLog(displayAmount) });
            
            res.status(201).json({
                message: "Pesanan berhasil dibuat",
                orderId,
                flow: "direct",
                paymentData: {
                    paymentNo: payment.paymentNo,
                    qrContent: payment.qrContent,
                    expired: payment.expired,
                    amount: displayAmount,
                    fee: payment.fee
                }
            });
        } else {
            sendUserWhatsApp(normalizedPhone, "pending", { name: recipient_name, email: recipient_email, order_id: orderId, total: rupiahLog(total) });
            
            res.status(201).json({
                message: "Pesanan berhasil dibuat",
                orderId,
                flow: "redirect",
                paymentUrl: payment.paymentUrl
            });
        }
    } catch (err) {
        console.log(err);
        res.status(500).json({ message: "Server Error" });
    }
};

// ===========================
// PUBLIK — cek status ringkas 1 order (dipakai halaman "kembali dari
// pembayaran" setelah redirect dari iPaymu; guest checkout gak punya token
// login jadi gak bisa pakai /my). Sengaja cuma return field non-sensitif.
// ===========================
exports.getPublicStatus = async (req, res) => {
    try {
        // readOrderMode aman walau kolom order_mode belum ada (migration 035
        // belum dijalankan): hasilnya "live" dan endpoint tetap jalan.
        if ((await readOrderMode(req.params.id)) === ORDER_MODES.TEST) {
            return res.status(404).json({ message: "Order tidak ditemukan" });
        }

        const { data, error } = await supabase
            .from("orders")
            .select("id, status, total, payment_type, created_at, paid_at")
            .eq("id", req.params.id)
            .maybeSingle();

        if (error || !data) return res.status(404).json({ message: "Order tidak ditemukan" });
        res.json(data);
    } catch (err) {
        res.status(500).json({ message: "Server Error" });
    }
};

// Cek transaksi via ID — dipakai tab "Cek Transaksi" di web utama.
// Sengaja publik (tanpa authMiddleware) supaya guest checkout juga bisa cek,
// tapi field yang dibalikin dibatasi (gak expose recipient_email dst) biar
// orang lain yang cuma nebak-nebak Order ID gak bisa lihat data sensitif.
exports.getPublicDetail = async (req, res) => {
    try {
        // Test order tidak pernah bisa dibuka dari tab "Cek Transaksi" publik.
        if ((await readOrderMode(req.params.id)) === ORDER_MODES.TEST) {
            return res.status(404).json({ message: "Transaksi tidak ditemukan" });
        }

        const { data: order, error } = await supabase
            .from("orders")
            .select("id, status, total, subtotal, discount_amount, promo_code, payment_type, items, created_at, paid_at")
            .eq("id", req.params.id)
            .maybeSingle();

        if (error || !order) return res.status(404).json({ message: "Transaksi tidak ditemukan" });

        const rawItems = Array.isArray(order.items) ? order.items : [];
        let items = rawItems.map((i) => ({ name: "Produk", quantity: i.qty || 1 }));

        if (rawItems.length) {
            const { data: products } = await supabase
                .from("products")
                .select("id, name")
                .in("id", rawItems.map((i) => i.id));
            items = rawItems.map((i) => {
                const p = (products || []).find((x) => String(x.id) === String(i.id));
                return { name: p ? p.name : "Produk", quantity: i.qty || 1 };
            });
        }

        res.json({
            id: order.id,
            type: "order",
            status: order.status,
            payment_type: order.payment_type,
            items,
            subtotal: order.subtotal,
            discount_amount: order.discount_amount,
            promo_code: order.promo_code,
            total: order.total,
            created_at: order.created_at,
            paid_at: order.paid_at
        });
    } catch (err) {
        console.log(err);
        res.status(500).json({ message: "Server Error" });
    }
};

exports.getMyOrders = async (req, res) => {
    try {
        const { data, error } = await supabase
            .from("orders")
            .select("*")
            .eq("user_id", req.user.id)
            .order("created_at", { ascending: false });

        if (error) {
            console.log(error);
            return res.status(500).json({ message: "Database Error" });
        }

        // FEATURE (audit Agustus 2026): "Riwayat Saya" sebelumnya tidak
        // pernah kasih tahu order mana yang sudah/belum dirating -- padahal
        // fitur rating-via-riwayat (mirip Shopee: "Beri Nilai" di kartu
        // pesanan) SUDAH bisa secara teknis (klik item -> tab Cek Transaksi
        // -> form rating muncul kalau eligible), tapi user tidak tahu order
        // mana yang perlu dinilai tanpa klik satu-satu. Tambahkan flag
        // `has_rating` di sini (1 query tambahan, bukan N+1 per order) biar
        // frontend bisa nampilin badge "Beri Rating" / "Sudah Dinilai"
        // langsung di daftar riwayat.
        // Riwayat pribadi pemilik TIDAK menampilkan test order: uji coba
        // checkout bukan pembelian, dan pemilik punya daftar khusus di
        // dashboard (GET /orders/admin/test).
        const visibleRows = stripTestOrders(data);

        const paidOrderIds = visibleRows
            .filter(o => o.status === "paid")
            .map(o => o.id);

        let ratedOrderIds = new Set();
        if (paidOrderIds.length > 0) {
            const { data: ratings, error: ratingErr } = await supabase
                .from("order_ratings")
                .select("order_id")
                .in("order_id", paidOrderIds);
            if (!ratingErr && ratings) {
                ratedOrderIds = new Set(ratings.map(r => r.order_id));
            }
            // Kalau query rating gagal, jangan sampai gagalkan seluruh
            // request riwayat -- cukup skip flag has_rating (frontend akan
            // treat sebagai unknown/tidak tampilkan badge untuk order itu).
        }

        const withRatingFlag = visibleRows.map(o => ({
            ...o,
            has_rating: o.status === "paid" ? ratedOrderIds.has(o.id) : null
        }));

        res.json(withRatingFlag);
    } catch (err) {
        console.log(err);
        res.status(500).json({ message: "Server Error" });
    }
};

// ===========================
// GET SEMUA PESANAN (untuk admin dashboard)
// select("*") dipakai (bukan enumerasi kolom) supaya tidak error kalau
// skema tabel `orders` kamu belum/tidak punya kolom tertentu (mis. status).
// Nama field di-alias di sini supaya langsung cocok dengan yang dipakai
// dashboard.js di frontend (customerName, date, dst) — tidak perlu ubah
// frontend lagi.
// ===========================
exports.getAllOrders = async (req, res) => {
    if (!["admin", "staff"].includes(req.user.role)) {
        return res.status(403).json({ message: "Akses ditolak, khusus admin" });
    }
    try {
        const { data, error } = await supabase
            .from("orders")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) {
            console.log(error);
            return res.status(500).json({ message: "Database Error" });
        }

        // Test order pemilik tidak pernah muncul di daftar operasional —
        // termasuk untuk staff. Daftar khususnya ada di
        // GET /orders/admin/test (superadmin + PIN).
        const orders = stripTestOrders(data).map(order => ({
            id: order.id,
            customerName: order.recipient_name,
            email: order.recipient_email,
            items: order.items,
            total: order.total,
            status: order.status || "pending", // fallback kalau kolom status belum ada
            paymentMethod: order.payment_method,
            date: order.created_at
        }));

        res.json(orders);
    } catch (err) {
        console.log(err);
        res.status(500).json({ message: "Server Error" });
    }
};

// ===========================
// WEBHOOK NOTIFIKASI IPAYMU
// Dipanggil langsung oleh server iPaymu (bukan dari frontend) tiap kali
// status pembayaran berubah. Ini SUMBER KEBENARAN status order — jangan
// pernah update status order cuma berdasarkan callback di frontend, karena
// itu bisa dipalsukan oleh user.
//
// iPaymu mengirim body berisi antara lain trx_id, status, reference_id, sid.
// Supaya gak asal percaya isi body webhook (bisa saja dipalsukan siapapun
// yang tahu URL notify-nya), kita cek ULANG statusnya langsung ke server
// iPaymu pakai trx_id sebelum update database (server-to-server, pakai
// signature ApiKey — jadi gak bisa dipalsukan).
//
// Daftarkan URL endpoint ini (https://domain-backend-kamu/api/orders/notification)
// di iPaymu Dashboard > Integrasi > Notify URL / API URL
// ===========================
exports.handleNotification = async (req, res) => {
    try {
        const body = req.body || {};
        const orderId = body.reference_id || body.referenceId;
        const trxId = body.trx_id || body.trxId;

        if (!orderId) {
            return res.status(400).json({ message: "reference_id tidak ada di body notifikasi" });
        }

        const { data: existingOrder } = await withOrderMode((withMode) =>
            supabase
                .from("orders")
                .select(withMode
                    ? "status, promo_code, recipient_name, recipient_email, items, subtotal, discount_amount, total, order_mode"
                    : "status, promo_code, recipient_name, recipient_email, items, subtotal, discount_amount, total")
                .eq("id", orderId)
                .maybeSingle()
        );

        if (!existingOrder) {
            return res.status(404).json({ message: "Order tidak ditemukan" });
        }

        // Test order tidak pernah lewat payment gateway, jadi webhook iPaymu
        // untuk ID itu PASTI palsu (atau ID-nya ditebak). Tolak diam-diam
        // tanpa menyentuh status dan tanpa mengirim notifikasi.
        if (isTestOrder(existingOrder)) {
            console.log(`Webhook iPaymu diabaikan untuk test order ${orderId}.`);
            return res.status(200).json({ message: "OK" });
        }

        // Verifikasi ulang ke server iPaymu — JANGAN PERNAH percaya status dari
        // body webhook begitu saja (endpoint ini publik, siapapun yang tahu
        // URL-nya bisa kirim POST palsu klaim "berhasil" tanpa bayar beneran).
        // Kalau verifikasi ke iPaymu gagal (trx_id gak ada / gak valid / iPaymu
        // error), order TIDAK diubah statusnya sama sekali — dicatat ke
        // notifikasi admin buat dicek manual. iPaymu otomatis retry webhook
        // kalau gagal, jadi ini gak bikin order asli ketinggalan status.
        let verifiedStatus = null;
        if (trxId) {
            try {
                const trx = await checkTransactionStatus(trxId);
                verifiedStatus = String(trx.Status || trx.status || "").toLowerCase();
            } catch (verifyErr) {
                console.log("Gagal verifikasi status ke iPaymu:", verifyErr.message);
            }
        }

        if (verifiedStatus === null) {
            notify("security", `⚠️ Notifikasi pembayaran order ${orderId} gak bisa diverifikasi ke iPaymu (trx_id: ${trxId || "-"}). Status order TIDAK diubah, cek manual di dashboard iPaymu.`);
            return res.status(200).json({ message: "Diterima, menunggu verifikasi" });
        }

        let status = "pending";
        if (["berhasil", "success", "1", "paid", "settlement"].includes(verifiedStatus)) {
            status = "paid";
        } else if (["pending", "0"].includes(verifiedStatus)) {
            status = "pending";
        } else if (["gagal", "expired", "cancel", "cancelled", "-1", "failed", "expire"].includes(verifiedStatus)) {
            status = "failed";
        }

        // Tegakkan status monotonik: jangan turunkan status dari 'paid'
        if (existingOrder.status === "paid" && status !== "paid") {
            console.log(`Mengabaikan update webhook menjadi ${status} karena order ${orderId} sudah paid.`);
            return res.status(200).json({ message: "OK (Ignored downgrade)" });
        }

        const updatePayload = {
            status,
            payment_type: body.via || body.channel || "ipaymu",
            transaction_id: trxId || null
        };
        if (status === "paid") {
            updatePayload.paid_at = new Date().toISOString();
        }

        // Kueri kondisional agar tidak menimpa jika status sudah paid oleh request lain (race condition)
        let query = supabase.from("orders").update(updatePayload).eq("id", orderId);
        if (status !== "paid") {
            query = query.neq("status", "paid");
        }
        if (status === "paid") {
            query = query.in("status", ["pending", "failed"]);
        }

        const { data: updatedRows, error } = await query.select();

        if (error) {
            console.log(error);
            return res.status(500).json({ message: "Gagal update status pesanan" });
        }

        if (!updatedRows || updatedRows.length === 0) {
            if (status === "paid" && existingOrder.status === "paid") await fulfillSaybotLidOrder(existingOrder);
            return res.status(200).json({ message: "OK (No status transition made)" });
        }

        if (status === "paid") await fulfillSaybotLidOrder(updatedRows[0]);
        if (status === "paid" && existingOrder.promo_code) {
            await incrementUsage(existingOrder.promo_code, existingOrder.recipient_email, orderId);
        }

        // kirim invoice email cuma sekali, pas transisi PERTAMA KALI ke "paid" —
        // gagal kirim email JANGAN sampai gagalin response ke iPaymu (bukan fatal)
        if (status === "paid" && existingOrder.recipient_email) {
            try {
                const rawItems = Array.isArray(existingOrder.items) ? existingOrder.items : [];
                const { data: products } = await supabase
                    .from("products")
                    .select("id, name, price")
                    .in("id", rawItems.map((i) => i.id));

                const items = rawItems.map((i) => {
                    const p = (products || []).find((x) => String(x.id) === String(i.id));
                    return { name: p ? p.name : "Produk", price: p ? p.price : 0, quantity: i.qty || 1 };
                });

                await sendOrderInvoiceEmail(existingOrder.recipient_email, {
                    orderId,
                    recipientName: existingOrder.recipient_name,
                    items,
                    subtotal: existingOrder.subtotal,
                    discountAmount: existingOrder.discount_amount,
                    promoCode: existingOrder.promo_code,
                    total: existingOrder.total
                });
            } catch (mailErr) {
                console.log("Gagal kirim invoice email:", mailErr.response?.data || mailErr.message);
            }
        }

        // kirim notif Telegram & WhatsApp cuma sekali, pas transisi PERTAMA KALI ke "paid"
        if (status === "paid" && existingOrder.status !== "paid") {
            sendTelegramNotification(
                `🛒 <b>Pembelian Baru</b>\nOrder ID: ${orderId}\nNama: ${existingOrder.recipient_name || "-"}\nTotal: ${rupiahLog(existingOrder.total)}`
            );
            sendWhatsAppNotification(
                `🛒 *Pembelian Baru*\nOrder ID: ${orderId}\nNama: ${existingOrder.recipient_name || "-"}\nTotal: ${rupiahLog(existingOrder.total)}`
            );

            // Anti-duplicate notification (idempotency) melalui service terpusat
            processNotificationEvent(orderId, "success").catch(e => console.log("Gagal trigger notif WA:", e));
        }

        // iPaymu expect balasan 200 OK sederhana
        res.status(200).json({ message: "OK" });
    } catch (err) {
        console.log(err);
        res.status(500).json({ message: err.message || "Server Error" });
    }
};

// ADMIN — Ubah status pesanan biasa. Cancel/refund memakai action service
// agar ada policy, idempotency, dan audit trail; status paid tetap hanya untuk
// rekonsiliasi/admin workflow yang sudah ada.
exports.updateOrderStatusAdmin = async (req, res) => {
    if (!["admin", "staff"].includes(req.user.role)) {
        return res.status(403).json({ message: "Akses ditolak, khusus admin" });
    }
    const { id } = req.params;
    const { status } = req.body;
    if (["cancelled", "refunded"].includes(status)) {
        req.body.action = status === "cancelled" ? "cancel" : "refund";
        return exports.adminOrderAction(req, res);
    }
    if (String(id).startsWith("TP")) {
        return res.status(400).json({ message: "Gunakan endpoint action topup untuk order TP" });
    }
    if (!["pending", "paid", "expired", "failed"].includes(status)) {
        return res.status(400).json({ message: "Status pesanan tidak valid" });
    }

    // Test order hanya boleh diubah lewat endpoint aksi test khusus
    // (superadmin + PIN + audit hash-chain). Jalur generik ini menolaknya
    // supaya tidak ada perubahan test order yang lolos tanpa jejak.
    if ((await readOrderMode(id)) === ORDER_MODES.TEST) {
        return res.status(403).json({
            code: "TEST_ORDER_REQUIRES_TEST_ENDPOINT",
            message: "Test order hanya bisa diubah lewat aksi test order (khusus Super Admin)."
        });
    }

    try {
        const { data, error } = await supabase
            .from("orders")
            .update({ status, updated_at: new Date().toISOString() })
            .eq("id", id)
            .select()
            .maybeSingle();

        if (error) return res.status(500).json({ message: "Gagal memperbarui status pesanan" });
        if (!data) return res.status(404).json({ message: "Pesanan tidak ditemukan" });

        notify("order", `📦 Admin ${req.user.email} mengubah status order #${id} menjadi "${status}"`);
        res.json({ message: `Status pesanan berhasil diubah menjadi ${status}`, data });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Server Error" });
    }
};

exports.adminOrderAction = async (req, res) => {
    if (!["admin", "staff"].includes(req.user.role)) {
        return res.status(403).json({ message: "Akses ditolak, khusus admin" });
    }
    if (String(req.params.id).startsWith("TP")) {
        return res.status(400).json({ message: "Gunakan endpoint action topup untuk order TP" });
    }
    const action = String(req.body.action || "").trim().toLowerCase();

    // Sama seperti updateOrderStatusAdmin: cancel/refund test order harus
    // lewat endpoint test khusus supaya selalu tercatat di hash chain.
    if ((await readOrderMode(req.params.id)) === ORDER_MODES.TEST) {
        return res.status(403).json({
            code: "TEST_ORDER_REQUIRES_TEST_ENDPOINT",
            message: "Test order hanya bisa diubah lewat aksi test order (khusus Super Admin)."
        });
    }

    try {
        const result = await performAdminOrderAction({
            orderType: "regular",
            orderId: req.params.id,
            action,
            adminUserId: req.user.id,
            reason: String(req.body.reason || "").trim().slice(0, 500)
        });
        if (!result.ok) return res.status(result.httpStatus || 409).json({ code: result.code, message: result.message });
        if (!result.alreadyDone) notify("order", `📦 Admin ${req.user.email} menjalankan ${action} order #${req.params.id}`);
        res.json({ message: result.alreadyDone ? "Aksi sudah pernah diproses" : `Aksi ${action} berhasil diproses`, data: result.order, already_done: !!result.alreadyDone });
    } catch (err) {
        console.error("adminOrderAction:", err);
        res.status(500).json({ code: "ADMIN_ORDER_ACTION_FAILED", message: "Aksi pesanan gagal diproses" });
    }
};

// ===========================================================
// TEST ORDER — KHUSUS PEMILIK (Super Admin + email NEXSHOP_OWNER_EMAILS)
//
// Semua endpoint di bawah memakai superAdminMiddleware + requireAdminPin
// (lihat routes/orderRoutes.js) dan hanya melayani order ber-order_mode
// 'test'. Aksi apa pun menulis satu baris hash-chain lewat
// recordTestOrderAudit, sehingga walau test order sengaja tidak muncul di
// daftar operasional, riwayatnya tetap utuh dan bisa diverifikasi.
// ===========================================================

// GET /api/orders/test/access — dipakai dashboard untuk memutuskan apakah
// panel Test Order ditampilkan. Hanya memberi tahu BOLEH/TIDAK; tidak
// membocorkan data order apa pun, jadi tidak perlu Security PIN.
exports.testOrderAccess = async (req, res) => {
    try {
        const { data, error } = await supabase
            .from("users")
            .select("role, email")
            .eq("id", req.user.id)
            .maybeSingle();

        if (error || !data) {
            return res.json({ allowed: false, reason: "USER_NOT_FOUND" });
        }

        // Daftar pemilik dibaca dari konfigurasi runtime (dashboard →
        // Login & Captcha), dengan fallback env NEXSHOP_OWNER_EMAILS.
        const owners = await getOwnerEmails();
        const allowed = canUseTestMode({ role: data.role, email: data.email, owners });
        res.json({
            allowed,
            mode: ORDER_MODES.TEST,
            owner_emails_configured: owners.length > 0
        });
    } catch (err) {
        console.error("testOrderAccess:", err);
        res.json({ allowed: false, reason: "LOOKUP_FAILED" });
    }
};

async function loadTestOrderForOwner(req, res) {
    const orderId = String(req.params.id || "");
    if (!orderId) {
        res.status(400).json({ message: "Order ID wajib diisi" });
        return null;
    }

    const mode = await readOrderMode(orderId);
    if (mode !== ORDER_MODES.TEST) {
        res.status(404).json({ message: "Test order tidak ditemukan" });
        return null;
    }

    const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("id", orderId)
        .maybeSingle();

    if (error || !data) {
        res.status(404).json({ message: "Test order tidak ditemukan" });
        return null;
    }
    return data;
}

// POST /api/orders/admin/test — daftar test order (hanya pemilik).
// POST, bukan GET: mengikuti pola modul bergerbang Security PIN lainnya,
// supaya PIN selalu ada di body dan tidak pernah masuk query string.
exports.listTestOrders = async (req, res) => {
    try {
        const limit = Math.min(Math.max(Number(req.body?.limit) || 50, 1), 200);
        const { data, error } = await supabase
            .from("orders")
            .select("id, user_id, recipient_name, recipient_email, payment_method, items, subtotal, discount_amount, total, status, order_mode, created_at, paid_at")
            .eq("order_mode", ORDER_MODES.TEST)
            .order("created_at", { ascending: false })
            .limit(limit);

        if (error) {
            // Kolom order_mode belum ada: fitur memang belum di-setup.
            if (isMissingOrderModeColumn(error)) {
                return res.status(503).json({
                    code: "ORDER_TEST_MODE_NOT_SETUP",
                    message: "Mode test order belum siap. Jalankan migrations/035_create_order_test_mode.sql di Supabase SQL Editor."
                });
            }
            console.log(error);
            return res.status(500).json({ message: "Gagal memuat test order" });
        }

        res.json({ mode: ORDER_MODES.TEST, count: (data || []).length, orders: data || [] });
    } catch (err) {
        console.error("listTestOrders:", err);
        res.status(500).json({ message: "Server Error" });
    }
};

// POST /api/orders/admin/test/:id/action — mark_paid | cancel (hanya pemilik).
exports.testOrderAction = async (req, res) => {
    const action = String(req.body.action || "").trim().toLowerCase();
    if (!["mark_paid", "cancel"].includes(action)) {
        return res.status(400).json({ code: "TEST_ORDER_ACTION_INVALID", message: "Aksi test order tidak valid (mark_paid / cancel)." });
    }

    try {
        const order = await loadTestOrderForOwner(req, res);
        if (!order) return;

        const fromStatus = String(order.status || "pending").toLowerCase();
        let nextStatus = fromStatus;

        if (action === "mark_paid") {
            if (fromStatus === "paid") {
                return res.json({ message: "Test order sudah lunas", data: order, already_done: true });
            }
            if (!["pending", "failed", "expired"].includes(fromStatus)) {
                return res.status(409).json({ code: "TEST_ORDER_NOT_MARKABLE", message: `Status ${fromStatus} tidak bisa ditandai lunas.` });
            }
            nextStatus = "paid";
        } else {
            if (["cancelled"].includes(fromStatus)) {
                return res.json({ message: "Test order sudah dibatalkan", data: order, already_done: true });
            }
            if (["paid"].includes(fromStatus)) {
                return res.status(409).json({ code: "TEST_ORDER_ALREADY_PAID", message: "Test order sudah lunas; batalkan setelah status di-reset tidak didukung." });
            }
            nextStatus = "cancelled";
        }

        const updatePayload = { status: nextStatus, updated_at: new Date().toISOString() };
        if (nextStatus === "paid") updatePayload.paid_at = new Date().toISOString();

        const { data: updated, error } = await supabase
            .from("orders")
            .update(updatePayload)
            .eq("id", order.id)
            .eq("order_mode", ORDER_MODES.TEST)
            .select()
            .maybeSingle();

        if (error) {
            console.log(error);
            return res.status(500).json({ message: "Gagal memperbarui test order" });
        }
        if (!updated) return res.status(409).json({ message: "Status test order berubah sebelum aksi selesai" });

        // Jejak audit WAJIB ditulis untuk setiap perubahan status. Kalau
        // gagal, operasinya sudah terjadi — dicatat di log server oleh
        // service, dan response tetap menyertakan audit_written: false
        // supaya pemilik tahu jejaknya belum lengkap.
        const audit = await recordTestOrderAudit({
            orderId: order.id,
            action: `test_order_${action}`,
            actorUserId: req.user.id,
            actorEmail: req.user.email,
            detail: { from_status: fromStatus, to_status: nextStatus, reason: String(req.body.reason || "").trim().slice(0, 300) }
        });

        res.json({
            message: nextStatus === "paid" ? "Test order ditandai lunas" : "Test order dibatalkan",
            data: updated,
            audit_written: audit.ok
        });
    } catch (err) {
        console.error("testOrderAction:", err);
        res.status(500).json({ message: "Server Error" });
    }
};

function isMissingAuditTable(error) {
    const code = String(error?.code || "");
    const message = String(error?.message || "");
    return code === "42P01" || code === "PGRST205" || /order_test_audit_logs/i.test(message);
}

// POST /api/orders/admin/test/audit — verifikasi rantai hash test order.
exports.verifyTestOrderAudit = async (req, res) => {
    try {
        const rows = await readRecentTestAudit(Number(req.body?.limit) || 200);
        const verification = verifyAuditChain(rows);
        res.json({
            checked: verification.checked,
            valid: verification.valid,
            issues: verification.issues,
            entries: rows
        });
    } catch (err) {
        if (isMissingAuditTable(err) || isMissingOrderModeColumn(err)) {
            return res.status(503).json({
                code: "ORDER_TEST_MODE_NOT_SETUP",
                message: "Jejak audit test order belum siap. Jalankan migrations/035_create_order_test_mode.sql di Supabase SQL Editor."
            });
        }
        console.error("verifyTestOrderAudit:", err);
        res.status(500).json({ message: "Gagal memverifikasi jejak audit" });
    }
};
