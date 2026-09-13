"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const html = fs.readFileSync(path.join(__dirname, "..", "nexshop-frontend", "marketplace.html"), "utf8");

assert.match(html, /function canUseDirectTokoVoucherDeposit\(user\)/);
assert.match(html, /user\.id\) === 1/);
assert.match(html, /String\(user\.role \|\| ""\)\.toLowerCase\(\) === "admin"/);
assert.match(html, /data-direct-tokovoucher/);
assert.match(html, /tokovoucher_deposit/);
assert.match(html, /\/topup\/direct-tokovoucher/);
assert.match(html, /security_pin/);
assert.match(html, /!canUseDirectTokoVoucherDeposit\(mktCurrentUser\)/);
assert.match(html, /mkt-checkout-success/);

console.log("PASS sim134_direct_tokovoucher_marketplace_visibility_contract");
