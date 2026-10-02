const supabase = require("../config/db");
const { notify } = require("../config/notify");
const { createCampaign } = require("../services/waMarketingService");
const { readOrderMode } = require("../services/orderModeService");
const { ORDER_MODES } = require("../utils/orderMode");

// Test order pemilik tidak boleh menyentuh data promo nyata (kuota &
// riwayat redemption). readOrderMode aman dipanggil walau migration 035
// belum dijalankan — hasilnya selalu "live".
async function isTestOrderId(orderId) {
    try {
        return (await readOrderMode(orderId)) === ORDER_MODES.TEST;
    } catch (_) {
        return false;
    }
}

function computeDiscount(promo, subtotal) {
    let discount = 0;
    if (promo.discount_type === "percent") {
        discount = (subtotal * Number(promo.discount_value)) / 100;
        if (promo.max_discount !== null && promo.max_discount !== undefined) {
            discount = Math.min(discount, Number(promo.max_discount));
        }
    } else {
        discount = Number(promo.discount_value);
    }
    // gak boleh sampai bikin total negatif
    return Math.min(discount, subtotal);
}

// Kalau promo.applicable_product_ids diisi (bukan null/kosong), kode ini
// cuma berlaku buat produk-produk itu — jumlahin cuma harga*qty dari item
// keranjang yang id-nya ada di daftar itu. Kalau kosong/null, artinya
// berlaku buat semua produk (perilaku lama, eligibleSubtotal = subtotal).
function computeEligibleSubtotal(promo, cartItems) {
    const restrictedIds = Array.isArray(promo.applicable_product_ids) ? promo.applicable_product_ids : null;
    if (!restrictedIds || restrictedIds.length === 0) {
        return cartItems.reduce((sum, i) => sum + Number(i.price) * Number(i.quantity), 0);
    }
    const idSet = new Set(restrictedIds.map(String));
    return cartItems
        .filter((i) => idSet.has(String(i.id)))
        .reduce((sum, i) => sum + Number(i.price) * Number(i.quantity), 0);
}

// Dipakai internal (checkout) DAN publik (tombol "Terapkan" di halaman toko)
// `email` opsional -- dari tombol "Terapkan" di form checkout, emailnya bisa
// aja belum diisi user pas itu (baru preview). Pengecekan yang BENERAN
// menentukan tetap di orderController pas create order, saat itu
// recipient_email pasti udah ada (field wajib).
//
// `cartItems` = array item keranjang yang HARGANYA sudah diambil dari
// database sendiri (bukan dari body request client) -- bentuknya
// [{ id, price, quantity }, ...]. Dipakai buat: (1) hitung subtotal beneran,
// (2) kalau kode promo dibatasi ke produk tertentu, hitung eligibleSubtotal
// (cuma dari produk yang eligible) yang jadi dasar perhitungan diskon.
async function validatePromoCode(code, cartItems, email = null) {
    if (!code) return { valid: false, message: "Kode promo wajib diisi" };
    if (!Array.isArray(cartItems) || cartItems.length === 0) {
        return { valid: false, message: "Keranjang kosong" };
    }

    const { data: promo, error } = await supabase
        .from("promo_codes")
        .select("*")
        .eq("code", code.toUpperCase().trim())
        .maybeSingle();

    if (error || !promo) {
        return { valid: false, message: "Kode promo tidak ditemukan" };
    }
    if (!promo.is_active) {
        return { valid: false, message: "Kode promo sudah tidak aktif" };
    }
    if (promo.expires_at && new Date(promo.expires_at) < new Date()) {
        return { valid: false, message: "Kode promo sudah kedaluwarsa" };
    }
    if (promo.max_uses !== null && promo.used_count >= promo.max_uses) {
        return { valid: false, message: "Kode promo sudah mencapai batas pemakaian" };
    }

    const subtotal = cartItems.reduce((sum, i) => sum + Number(i.price) * Number(i.quantity), 0);
    const eligibleSubtotal = computeEligibleSubtotal(promo, cartItems);

    const isRestricted = Array.isArray(promo.applicable_product_ids) && promo.applicable_product_ids.length > 0;
    if (isRestricted && eligibleSubtotal <= 0) {
        return { valid: false, message: "Kode promo ini cuma berlaku buat produk tertentu yang gak ada di keranjang kamu" };
    }

    if (eligibleSubtotal < Number(promo.min_purchase || 0)) {
        return {
            valid: false,
            message: isRestricted
                ? `Minimal belanja ${rupiahServer(promo.min_purchase)} dari produk yang eligible untuk pakai kode ini`
                : `Minimal belanja ${rupiahServer(promo.min_purchase)} untuk pakai kode ini`
        };
    }
    if (promo.max_uses_per_user && email) {
        const { count } = await supabase
            .from("promo_redemptions")
            .select("id", { count: "exact", head: true })
            .eq("promo_code_id", promo.id)
            .eq("email", email.toLowerCase().trim());

        if ((count || 0) >= promo.max_uses_per_user) {
            return { valid: false, message: "Kamu sudah pernah pakai kode promo ini sebelumnya" };
        }
    }

    const discount = computeDiscount(promo, eligibleSubtotal);
    return { valid: true, promo, discount, subtotal, eligibleSubtotal };
}

function rupiahServer(n) {
    return "Rp" + Number(n).toLocaleString("id-ID");
}

// ===========================================================
// PUBLIK — validasi kode dari halaman toko (dipanggil pas klik "Terapkan").
// Ambil harga produk dari database sendiri (bukan percaya subtotal yang
// dikirim client) -- konsisten sama cara orderController.create() kerja,
// dan wajib biar bisa nentuin eligibleSubtotal buat kode promo yang
// dibatasi ke produk tertentu.
// ===========================================================
exports.validate = async (req, res) => {
    const { code, cart, email } = req.body;

    if (!Array.isArray(cart) || cart.length === 0) {
        return res.status(400).json({ valid: false, message: "Keranjang kosong" });
    }

    try {
        const ids = cart.map((i) => i.id);
        const { data: dbProducts, error: prodErr } = await supabase
            .from("products")
            .select("id, price")
            .in("id", ids);

        if (prodErr) {
            return res.status(500).json({ valid: false, message: "Gagal mengambil data produk" });
        }

        const cartItems = cart.map((i) => {
            const p = dbProducts.find((x) => String(x.id) === String(i.id));
            return { id: i.id, price: p ? p.price : 0, quantity: Number(i.qty) || 0 };
        });

        const result = await validatePromoCode(code, cartItems, email);
        if (!result.valid) {
            return res.status(400).json(result);
        }

        res.json({
            valid: true,
            code: result.promo.code,
            discount: result.discount,
            discount_type: result.promo.discount_type,
            discount_value: result.promo.discount_value,
            description: result.promo.description
        });
    } catch (err) {
        console.log(err);
        res.status(500).json({ valid: false, message: "Server Error" });
    }
};

// ===========================================================
// ADMIN — CRUD kode promo
// ===========================================================
exports.getAll = async (req, res) => {
    if (!["admin", "staff"].includes(req.user.role)) {
        return res.status(403).json({ message: "Akses ditolak, khusus admin" });
    }
    try {
        const { data, error } = await supabase
            .from("promo_codes")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) return res.status(500).json({ message: "Database Error" });
        res.json(data || []);
    } catch (err) {
        res.status(500).json({ message: "Server Error" });
    }
};

exports.create = async (req, res) => {
    if (!["admin", "staff"].includes(req.user.role)) {
        return res.status(403).json({ message: "Akses ditolak, khusus admin" });
    }

    const { code, description, discount_type, discount_value, max_discount, min_purchase, max_uses, max_uses_per_user, is_active, expires_at, applicable_product_ids } = req.body;

    if (!code || !discount_value) {
        return res.status(400).json({ message: "Kode dan nilai diskon wajib diisi" });
    }
    if (!["percent", "fixed"].includes(discount_type)) {
        return res.status(400).json({ message: "Tipe diskon tidak valid" });
    }

    // null / [] = berlaku semua produk. Kalau diisi, bersihin jadi array string
    // trimmed & unik -- SENGAJA gak dipaksa jadi Number lagi, karena produk
    // topup diamond pakai kode_produk yang formatnya string/alfanumerik
    // (mis. "ML86"), bukan cuma id angka kayak produk biasa.
    const cleanProductIds = Array.isArray(applicable_product_ids) && applicable_product_ids.length > 0
        ? [...new Set(applicable_product_ids.map((id) => String(id).trim()).filter(Boolean))]
        : null;

    try {
        const { data, error } = await supabase
            .from("promo_codes")
            .insert([{
                code: code.toUpperCase().trim(),
                description,
                discount_type,
                discount_value: Number(discount_value),
                max_discount: max_discount ? Number(max_discount) : null,
                min_purchase: Number(min_purchase || 0),
                max_uses: max_uses ? Number(max_uses) : null,
                max_uses_per_user: max_uses_per_user ? Number(max_uses_per_user) : null,
                is_active: is_active !== undefined ? !!is_active : true,
                expires_at: expires_at || null,
                applicable_product_ids: cleanProductIds
            }])
            .select();

        if (error) {
            if (error.code === "23505") {
                return res.status(400).json({ message: "Kode promo ini sudah ada" });
            }
            console.log(error);
            return res.status(500).json({ message: "Gagal membuat kode promo" });
        }

        notify("promo_code", `🎟️ ${req.user.email} membuat kode promo "${data[0].code}"`);
        if (data[0].is_active) {
            createCampaign({ kind: "voucher", title: `Voucher baru: ${data[0].code}`, message: `Halo {name} 👋\n\nAda voucher baru untuk kamu di NexShop. Gunakan kode *{promo_code}*${data[0].description ? `\n${data[0].description}` : ""}${data[0].expires_at ? `\nBerlaku sampai: ${data[0].expires_at}` : ""}`, promo_code: data[0].code }).catch((error) => console.warn("Voucher campaign queue dilewati:", error.message));
        }
        res.status(201).json({ message: "Kode promo berhasil dibuat", data: data[0] });
    } catch (err) {
        console.log(err);
        res.status(500).json({ message: "Server Error" });
    }
};

exports.update = async (req, res) => {
    if (!["admin", "staff"].includes(req.user.role)) {
        return res.status(403).json({ message: "Akses ditolak, khusus admin" });
    }

    const { id } = req.params;
    const { description, discount_type, discount_value, max_discount, min_purchase, max_uses, max_uses_per_user, is_active, expires_at, applicable_product_ids } = req.body;

    const payload = { updated_at: new Date().toISOString() };
    if (description !== undefined) payload.description = description;
    if (discount_type !== undefined) payload.discount_type = discount_type;
    if (discount_value !== undefined) payload.discount_value = Number(discount_value);
    if (max_discount !== undefined) payload.max_discount = max_discount ? Number(max_discount) : null;
    if (min_purchase !== undefined) payload.min_purchase = Number(min_purchase);
    if (max_uses !== undefined) payload.max_uses = max_uses ? Number(max_uses) : null;
    if (max_uses_per_user !== undefined) payload.max_uses_per_user = max_uses_per_user ? Number(max_uses_per_user) : null;
    if (is_active !== undefined) payload.is_active = !!is_active;
    if (expires_at !== undefined) payload.expires_at = expires_at || null;
    if (applicable_product_ids !== undefined) {
        payload.applicable_product_ids = Array.isArray(applicable_product_ids) && applicable_product_ids.length > 0
            ? [...new Set(applicable_product_ids.map((pid) => String(pid).trim()).filter(Boolean))]
            : null;
    }

    try {
        const { data, error } = await supabase
            .from("promo_codes")
            .update(payload)
            .eq("id", id)
            .select();

        if (error) return res.status(500).json({ message: "Gagal update kode promo" });
        if (!data.length) return res.status(404).json({ message: "Kode promo tidak ditemukan" });

        notify("promo_code", `🎟️ ${req.user.email} mengubah kode promo "${data[0].code}"`);
        if (data[0].is_active) {
            createCampaign({ kind: "voucher", title: `Voucher diperbarui: ${data[0].code}`, message: `Halo {name} 👋\n\nVoucher NexShop *{promo_code}* telah diperbarui.${data[0].description ? `\n${data[0].description}` : ""}${data[0].expires_at ? `\nBerlaku sampai: ${data[0].expires_at}` : ""}`, promo_code: data[0].code }).catch((error) => console.warn("Voucher update campaign queue dilewati:", error.message));
        }
        res.json({ message: "Kode promo berhasil diperbarui", data: data[0] });
    } catch (err) {
        res.status(500).json({ message: "Server Error" });
    }
};

exports.remove = async (req, res) => {
    if (!["admin", "staff"].includes(req.user.role)) {
        return res.status(403).json({ message: "Akses ditolak, khusus admin" });
    }
    const { id } = req.params;
    try {
        const { error } = await supabase.from("promo_codes").delete().eq("id", id);
        if (error) return res.status(500).json({ message: "Gagal menghapus kode promo" });
        notify("promo_code", `🗑️ ${req.user.email} menghapus kode promo (id ${id})`);
        res.json({ message: "Kode promo berhasil dihapus" });
    } catch (err) {
        res.status(500).json({ message: "Server Error" });
    }
};

// dipakai controller lain (orderController) buat validasi ulang di server
// pas checkout — JANGAN PERNAH percaya angka diskon yang dikirim frontend
exports.validatePromoCode = validatePromoCode;

// dipakai orderController buat naikkan pemakaian setelah pembayaran sukses,
// idempotent-safe karena dipanggil cuma sekali per transisi ke "paid".
// Pakai fungsi database "increment_promo_usage" (lihat migrations-09) yang
// atomic pakai row lock -- FIX buat race condition sebelumnya (dua transaksi
// lunas hampir bersamaan bisa lolos dari max_uses karena baca+tulisnya gak
// atomic). email & orderId dicatat ke promo_redemptions buat penegakan
// max_uses_per_user.
exports.incrementUsage = async (code, email = null, orderId = null) => {
    if (!code) return;
    try {
        // Order test pemilik TIDAK boleh ikut menghabiskan kuota kode promo:
        // uji coba checkout tidak boleh mengubah stok/pemakaian yang nyata.
        if (orderId && await isTestOrderId(orderId)) {
            console.log(`incrementUsage dilewati: order ${orderId} adalah test order.`);
            return;
        }

        const { data: promo } = await supabase
            .from("promo_codes")
            .select("id")
            .eq("code", code.toUpperCase().trim())
            .maybeSingle();

        if (!promo) return;

        const { data: result, error: rpcErr } = await supabase
            .rpc("increment_promo_usage", { p_promo_id: promo.id })
            .maybeSingle();

        if (rpcErr) {
            console.log("Gagal increment usage kode promo (RPC):", rpcErr.message);
            return;
        }
        if (!result || !result.success) {
            // batas pemakaian udah kesentuh duluan sama transaksi lain yang
            // barengan -- order tetap "paid" (uangnya udah masuk), cuma
            // gak nambah hitungan lagi. Dicatat biar admin tau ada gap
            // antara stok kode promo vs jumlah order yang klaim pakai kode ini.
            console.log(`⚠️ Kode promo "${code}" gagal nambah used_count (kemungkinan udah kena limit barengan transaksi lain)`);
            return;
        }

        if (email && orderId) {
            const { error: logErr } = await supabase
                .from("promo_redemptions")
                .insert([{ promo_code_id: promo.id, email: email.toLowerCase().trim(), order_id: orderId }]);
            if (logErr) console.log("Gagal catat promo_redemptions:", logErr.message);
        }
    } catch (err) {
        console.log("Gagal increment usage kode promo:", err.message);
    }
};
