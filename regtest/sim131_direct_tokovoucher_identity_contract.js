"use strict";

const assert = require("assert");

const {
  isAuthorizedDirectTokoVoucherBuyer
} = require("../nexshop-backend/middleware/directTokovoucherPurchaseMiddleware");

const approved = {
  id: 1,
  fullname: "Ariel Budi",
  email: "nexshop.my.id@gmail.com",
  role: "admin",
  email_verified: true,
  is_blacklisted: false
};

assert.strictEqual(isAuthorizedDirectTokoVoucherBuyer(approved), true, "hanya akun pemilik yang tervalidasi boleh memakai deposit Tokcer");
assert.strictEqual(isAuthorizedDirectTokoVoucherBuyer({ ...approved, role: "staff" }), false, "staff tidak boleh memakai deposit Tokcer");
assert.strictEqual(isAuthorizedDirectTokoVoucherBuyer({ ...approved, email: "other@example.com" }), false, "email lain tidak boleh memakai deposit Tokcer");
assert.strictEqual(isAuthorizedDirectTokoVoucherBuyer({ ...approved, fullname: "Ariel" }), false, "nama lain tidak boleh memakai deposit Tokcer");
assert.strictEqual(isAuthorizedDirectTokoVoucherBuyer({ ...approved, email_verified: false }), false, "email belum tervalidasi tidak boleh memakai deposit Tokcer");
assert.strictEqual(isAuthorizedDirectTokoVoucherBuyer({ ...approved, is_blacklisted: true }), false, "akun blacklist tidak boleh memakai deposit Tokcer");

console.log("PASS sim131_direct_tokovoucher_identity_contract");
