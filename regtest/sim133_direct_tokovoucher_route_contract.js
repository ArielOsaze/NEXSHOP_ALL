"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8").replace(/\r\n/g, "\n");

const routes = read("nexshop-backend/routes/topupRoutes.js");
const controller = read("nexshop-backend/controllers/topupController.js");

assert.match(routes, /requireDirectTokoVoucherBuyer/, "route harus memuat guard pemilik deposit Tokcer");
assert.match(
    routes,
    /router\.post\("\/direct-tokovoucher",\s*checkoutLimiter,\s*authMiddleware,\s*requireDirectTokoVoucherBuyer,\s*directTokoVoucherPurchaseLimiter,\s*requireAdminPin,\s*topupController\.createDirectTokoVoucher\)/,
    "route direct harus memakai JWT, identitas DB, limiter, dan Security PIN"
);
assert.match(controller, /exports\.createDirectTokoVoucher\s*=\s*async/, "controller pembelian deposit Tokcer harus tersedia");
assert.match(controller, /buildDirectTokoVoucherOrder/, "controller harus memakai builder order tanpa iPaymu");
assert.match(controller, /await fulfillOrder\(order\)/, "pembelian deposit harus langsung diproses ke Tokcer");

console.log("PASS sim133_direct_tokovoucher_route_contract");
