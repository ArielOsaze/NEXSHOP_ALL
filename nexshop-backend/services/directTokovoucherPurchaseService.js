const { isBankTransfer } = require("../utils/productContract");
const DIRECT_TOKOVOUCHER_PAYMENT_METHOD = "tokovoucher_deposit";

function requiredText(value, field) {
    const text = String(value || "").trim();
    if (!text) throw new Error(`${field} wajib tersedia untuk pembelian deposit Tokcer.`);
    return text;
}

function supplierCost(value) {
    const amount = Number(value);
    if (!Number.isSafeInteger(amount) || amount < 0 || amount > 1000000000) {
        throw new Error("Harga modal Tokcer tidak valid.");
    }
    return amount;
}

function buildDirectTokoVoucherOrder({ orderId, user, product, target, nominal }) {
    const transfer = isBankTransfer(product);
    const rawNominal = String(nominal ?? "").trim();
    const transferNominal = Number(rawNominal);
    if (transfer && (!rawNominal || !Number.isSafeInteger(transferNominal) || transferNominal < 10000 || transferNominal > 50000000)) {
        throw new Error("Nominal transfer wajib diisi antara Rp10.000 dan Rp50.000.000.");
    }
    const cost = supplierCost(product?.harga_beli) + (transfer ? transferNominal : 0);
    const bank = target?.server_id;
    if (transfer && (!bank || !/^[A-Za-z0-9_-]+$/.test(bank))) {
        throw new Error("Bank ID tidak valid.");
    }
    return {
        id: requiredText(orderId, "Order ID"),
        user_id: Number(user?.id),
        kode_produk: requiredText(product?.kode_produk, "Kode produk"),
        nama_produk: requiredText(product?.nama, "Nama produk"),
        tujuan: requiredText(target?.tujuan, "Tujuan"),
        target_kind: requiredText(target?.target_kind, "Jenis tujuan"),
        server_id: transfer ? `${bank}:${transferNominal}` : (bank || null),
        recipient_email: requiredText(user?.email, "Email akun"),
        recipient_phone: requiredText(user?.phone_normalized || user?.phone, "Nomor WhatsApp akun"),
        harga: cost,
        subtotal: cost,
        payment_method: DIRECT_TOKOVOUCHER_PAYMENT_METHOD,
        payment_provider: "tokovoucher",
        payment_status: "paid",
        status: "processing"
    };
}

module.exports = {
    DIRECT_TOKOVOUCHER_PAYMENT_METHOD,
    buildDirectTokoVoucherOrder
};
