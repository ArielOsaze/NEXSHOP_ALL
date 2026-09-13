const supabase = require("../config/db");

const DIRECT_TOKOVOUCHER_TARGET = "Input langsung di TokoVoucher";
const DIRECT_TOKOVOUCHER_PAYMENT_METHOD = "tokovoucher_direct";
const MAX_REF_ID_LENGTH = 160;
const MAX_PRODUCT_CODE_LENGTH = 160;
const MAX_PROVIDER_TEXT_LENGTH = 1000;

function normalizeTokoVoucherStatus(value) {
    const status = String(value == null ? "" : value).trim().toLowerCase();
    if (["sukses", "success", "1"].includes(status)) return "sukses";
    if (["gagal", "failed", "failure", "0"].includes(status)) return "gagal";
    return "processing";
}

function cleanRequiredText(value, field, maxLength) {
    const text = String(value == null ? "" : value).trim();
    if (!text) throw new Error(`Payload TokoVoucher tidak memiliki ${field}.`);
    if (text.length > maxLength) throw new Error(`Field ${field} TokoVoucher terlalu panjang.`);
    return text;
}

function cleanOptionalText(value, maxLength) {
    const text = String(value == null ? "" : value).trim();
    return text ? text.slice(0, maxLength) : null;
}

function parsePrice(value) {
    const price = Number(value);
    if (!Number.isFinite(price) || price < 0 || price > 1000000000) {
        throw new Error("Harga dari payload TokoVoucher tidak valid.");
    }
    return price;
}

function buildDirectTokoVoucherHistoryOrder(payload) {
    const refId = cleanRequiredText(payload?.ref_id, "ref_id", MAX_REF_ID_LENGTH);
    const productCode = cleanRequiredText(payload?.produk, "produk", MAX_PRODUCT_CODE_LENGTH);
    const message = cleanOptionalText(payload?.message || payload?.error_msg, MAX_PROVIDER_TEXT_LENGTH);

    return {
        id: refId,
        user_id: null,
        kode_produk: productCode,
        nama_produk: productCode,
        tujuan: DIRECT_TOKOVOUCHER_TARGET,
        target_kind: "external_manual",
        harga: parsePrice(payload?.price),
        status: normalizeTokoVoucherStatus(payload?.status),
        payment_method: DIRECT_TOKOVOUCHER_PAYMENT_METHOD,
        payment_provider: "tokovoucher",
        tv_ref_id: refId,
        tv_trx_id: cleanOptionalText(payload?.trx_id, MAX_REF_ID_LENGTH),
        tv_sn: cleanOptionalText(payload?.sn, MAX_PROVIDER_TEXT_LENGTH),
        tv_message: message
    };
}

async function recordDirectTokoVoucherHistory(payload, client = supabase) {
    const order = buildDirectTokoVoucherHistoryOrder(payload);
    const { data, error } = await client
        .from("topup_orders")
        .insert([order])
        .select("id, status, tv_trx_id")
        .maybeSingle();

    if (!error) return { created: true, order: data || order };
    if (error.code !== "23505") throw error;

    const { data: existing, error: existingError } = await client
        .from("topup_orders")
        .select("id, status, tv_trx_id")
        .eq("id", order.id)
        .maybeSingle();
    if (existingError || !existing) throw existingError || error;
    return { created: false, order: existing };
}

module.exports = {
    buildDirectTokoVoucherHistoryOrder,
    normalizeTokoVoucherStatus,
    recordDirectTokoVoucherHistory
};
