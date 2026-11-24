"use strict";

/**
 * Entry point Vercel: seluruh /api/* diteruskan ke aplikasi Express yang sama
 * dengan yang berjalan di VPS, jadi kontrak API, middleware, RBAC, dan rate
 * limit tidak berubah sama sekali.
 *
 * Catatan body: Vercel sudah mem-parse JSON sebelum handler dipanggil. Kita
 * tandai `req._body = true` supaya express.json() tidak mencoba membaca ulang
 * stream yang sudah habis, dan menyimpan `req.rawBody` agar verifikasi tanda
 * tangan webhook tetap punya bahan.
 */

process.env.VERCEL = process.env.VERCEL || "1";

const app = require("../nexshop-backend/server");

module.exports = function handler(req, res) {
    if ((req.url || "").startsWith("/api/_engine")) {
        const mesin = {};
        try { mesin.qris = require("../nexshop-backend/utils/qrisDinamis").mesin; } catch (e) { mesin.qris = "error"; }
        try { mesin.harga = require("../nexshop-backend/utils/resellerPricing").mesin; } catch (e) { mesin.harga = "error"; }
        try { mesin.telepon = require("../nexshop-backend/utils/phoneNumber").mesin; } catch (e) { mesin.telepon = "error"; }
        try { mesin.promo = require("../nexshop-backend/utils/promoDiscountSplit").mesin; } catch (e) { mesin.promo = "error"; }
        res.statusCode = 200;
        res.setHeader("Content-Type", "application/json");
        res.setHeader("Cache-Control", "no-store");
        res.end(JSON.stringify(mesin));
        return;
    }
    if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
        if (typeof req.rawBody !== "string") {
            req.rawBody = JSON.stringify(req.body);
        }
        req._body = true;
    }
    return app(req, res);
};
