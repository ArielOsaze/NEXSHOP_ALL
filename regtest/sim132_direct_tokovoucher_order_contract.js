"use strict";

const assert = require("assert");
const { buildDirectTokoVoucherOrder } = require("../nexshop-backend/services/directTokovoucherPurchaseService");

const order = buildDirectTokoVoucherOrder({
    orderId: "TPDIRECTTEST001",
    user: { id: 1, email: "nexshop.my.id@gmail.com", phone_normalized: "+628123456789" },
    product: { kode_produk: "ML86", nama: "Mobile Legends 86", harga_beli: 20000 },
    target: { tujuan: "12345678", server_id: "1234", target_kind: "player_id" }
});

assert.deepStrictEqual(order, {
    id: "TPDIRECTTEST001",
    user_id: 1,
    kode_produk: "ML86",
    nama_produk: "Mobile Legends 86",
    tujuan: "12345678",
    target_kind: "player_id",
    server_id: "1234",
    recipient_email: "nexshop.my.id@gmail.com",
    recipient_phone: "+628123456789",
    harga: 20000,
    subtotal: 20000,
    payment_method: "tokovoucher_deposit",
    payment_provider: "tokovoucher",
    payment_status: "paid",
    status: "processing"
});
assert.throws(() => buildDirectTokoVoucherOrder({ orderId: "x", user: { id: 1 }, product: { harga_beli: -1 }, target: {} }), /harga modal/i);

console.log("PASS sim132_direct_tokovoucher_order_contract");
