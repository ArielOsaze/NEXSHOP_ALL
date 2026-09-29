"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { buildDirectTokoVoucherOrder } = require("../nexshop-backend/services/directTokovoucherPurchaseService");
const { isBankTransfer } = require("../nexshop-backend/utils/productContract");

const product = {
    kode_produk: "TFBANK", nama: "Transfer Bank", source_operator_name: "Transfer Bank",
    harga_beli: 2000, harga_jual: 2500
};
const user = { id: 7, email: "buyer@example.com", phone_normalized: "6281234567890" };
const target = { tujuan: "1234567890", server_id: "BCA", target_kind: "bank_account" };

// No network, DB, order or provider call: model only server-side order assembly.
test("public guest and logged-in routes share validated amount path; direct route supplies nominal", () => {
    const routes = fs.readFileSync(path.join(__dirname, "../nexshop-backend/routes/topupRoutes.js"), "utf8");
    const controller = fs.readFileSync(path.join(__dirname, "../nexshop-backend/controllers/topupController.js"), "utf8");
    const marketplace = fs.readFileSync(path.join(__dirname, "../nexshop-frontend/marketplace.html"), "utf8");
    assert.match(routes, /router\.post\("\/", checkoutLimiter, optionalAuthMiddleware, portalCheckoutAuthMiddleware, topupController\.create\)/);
    assert.match(controller, /if \(isBankTransfer\(product\)\)\s*\{\s*transferNominal = Number\(req\.body\.nominal\)/);
    assert.match(controller, /product\.harga_jual \+= transferNominal;[\s\S]*?server_id = `\$\{server_id\}:\$\{transferNominal\}`/);
    assert.match(controller, /order = buildDirectTokoVoucherOrder\(\{\s*orderId,\s*nominal: req\.body\?\.nominal/);
    assert.match(controller, /catch \(inputError\)\s*\{\s*return res\.status\(400\)/);
    assert.match(marketplace, /nominal: nominalValue,[\s\S]*?endpoint = isDirectTokoVoucherDeposit/);
});

test("direct deposit transfer carries displayed nominal into payable order and supplier bank:nominal", () => {
    assert.equal(isBankTransfer(product), true);
    const order = buildDirectTokoVoucherOrder({ orderId: "MOCK-1", user, product, target, nominal: 50000 });
    assert.equal(order.harga, 52000);
    assert.equal(order.subtotal, 52000);
    assert.equal(order.server_id, "BCA:50000");
});

test("non-bank direct deposit preserves fixed supplier cost", () => {
    const order = buildDirectTokoVoucherOrder({ orderId: "MOCK-2", user, product: { ...product, kode_produk: "ML86", nama: "86 Diamonds", source_operator_name: "ML" }, target });
    assert.equal(order.harga, 2000);
    assert.equal(order.server_id, "BCA");
});

for (const nominal of [undefined, null, "", "abc", 9999, 50000001, 10000.5, "10000.5"]) {
    test(`direct transfer rejects invalid nominal ${JSON.stringify(nominal)}`, () => {
        assert.throws(() => buildDirectTokoVoucherOrder({ orderId: "MOCK-3", user, product, target, nominal }), /Nominal transfer/);
    });
}

test("supplier amount comes from order and never from client-supplied payment amount", () => {
    const order = buildDirectTokoVoucherOrder({ orderId: "MOCK-4", user, product, target: { ...target, amount: 2000 }, nominal: 50000 });
    assert.equal(order.server_id, "BCA:50000");
});
