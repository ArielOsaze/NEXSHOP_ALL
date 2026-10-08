"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");


// ── Gabungan SEMUA CSS portal yang BENAR-BENAR dimuat halaman ─────────────
// Regtest lama membaca satu berkas (portal-reseller.css) yang sudah dihapus
// bersama desain lama. Membaca gabungan dari <link> di HTML membuat uji ini
// tidak bergantung pada nama berkas tertentu, dan tetap menguji hal yang
// sama: apakah aturannya ADA di CSS yang dikirim ke browser.
function __bacaCssPortal() {
    const html = fs.readFileSync(path.join(__dirname, "..", "nexshop-frontend", "portal-reseller.html"), "utf8");
    const berkas = [...html.matchAll(/href="([^"]*portal-reseller[^"]*\.css)[^"]*"/g)]
        .map((m) => m[1].replace(/^\//, ""))
        .filter((v, i, a) => a.indexOf(v) === i);
    return berkas
        .map((f) => {
            const p = path.join(__dirname, "..", "nexshop-frontend", f);
            return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
        })
        .join("\n");
}

const wallet = fs.readFileSync(path.join(root, "nexshop-backend", "controllers", "walletController.js"), "utf8");
const ipaymu = fs.readFileSync(path.join(root, "nexshop-backend", "config", "ipaymu.js"), "utf8");
const portal = fs.readFileSync(path.join(root, "nexshop-frontend", "portal-reseller.html"), "utf8");
const css = __bacaCssPortal();

assert.match(wallet, /bca:\s*\{\s*method:\s*"va",\s*channel:\s*"bca"\s*\}/);
assert.match(wallet, /mandiri:\s*\{\s*method:\s*"va",\s*channel:\s*"mandiri"\s*\}/);
assert.match(wallet, /paymentChannel:\s*resolvedPaymentChannel/);
assert.match(wallet, /payment_channel:\s*resolvedPaymentChannel/);
assert.match(wallet, /if \(paymentMethod === "bca" \|\| paymentMethod === "mandiri"\)/);

assert.match(ipaymu, /PaymentNo.*paymentNo.*VaNumber.*VirtualAccount.*PaymentCode/);
assert.match(ipaymu, /paymentName:.*PaymentName.*BankName/);
assert.match(ipaymu, /Provider tidak mengembalikan nomor Virtual Account/);

assert.match(portal, /id="depositVaCard"[^>]*hidden/);
assert.match(portal, /selectedDepositMethod !== "qris" && paymentNo/);
assert.match(portal, /id="resellerVaNumber"/);
assert.match(portal, /id="resellerVaExpiry"/);
assert.match(portal, /portal-deposit-va-number/);
assert.match(css, /portal-deposit-va-card/);
assert.match(css, /portal-deposit-va-number/);

console.log("PASS sim128_portal_deposit_va_channel_contract");