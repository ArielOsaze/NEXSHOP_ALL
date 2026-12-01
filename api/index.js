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

const imgCache = new Map();
const IMG_HOST = /(^|\.)(aplikasikreasi\.id|duniagames\.co\.id|wikimedia\.org|kompas\.com|detik\.net|promediateknologi\.id|tapimg\.net|pinimg\.com|googleusercontent\.com)$/i;

async function layaniGambar(req, res, urlObj) {
    const target = urlObj.searchParams.get("u") || "";
    const lebar = Math.min(Math.max(Number(urlObj.searchParams.get("w")) || 96, 24), 640);
    let u;
    try { u = new URL(target); } catch (e) { res.statusCode = 400; return res.end("url"); }
    if (!/^https?:$/.test(u.protocol) || !IMG_HOST.test(u.hostname)) { res.statusCode = 403; return res.end("host"); }

    const kunci = lebar + "|" + u.href;
    if (imgCache.has(kunci)) {
        const isi = imgCache.get(kunci);
        res.statusCode = 200;
        res.setHeader("Content-Type", "image/webp");
        res.setHeader("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=604800");
        return res.end(isi);
    }

    try {
        const ac = new AbortController();
        const t = setTimeout(() => ac.abort(), 8000);
        const r = await fetch(u.href, { signal: ac.signal, headers: { "User-Agent": "Mozilla/5.0 NexShopImageProxy" } });
        clearTimeout(t);
        if (!r.ok) { res.statusCode = 502; return res.end("upstream " + r.status); }
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length > 5 * 1024 * 1024) { res.statusCode = 413; return res.end("besar"); }
        // CDN supplier kadang mengirim gambar valid sebagai application/octet-stream
        // (.jfif), jadi keputusan gambar/tidak diambil dari hasil decode sharp.
        const sharp = require("sharp");
        let hasil;
        try {
            hasil = await sharp(buf).resize({ width: lebar, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
        } catch (e) {
            res.statusCode = 415; return res.end("bukan gambar");
        }
        if (imgCache.size > 300) imgCache.clear();
        imgCache.set(kunci, hasil);
        res.statusCode = 200;
        res.setHeader("Content-Type", "image/webp");
        res.setHeader("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=604800");
        res.end(hasil);
    } catch (e) {
        res.statusCode = 502; res.end("gagal: " + String(e && e.message).slice(0, 120));
    }
}

module.exports = function handler(req, res) {
    if ((req.url || "").startsWith("/api/img")) {
        layaniGambar(req, res, new URL(req.url, "http://x"));
        return;
    }
    if ((req.url || "").startsWith("/api/wa-cloud/webhook")) {
        const wa = require("../nexshop-backend/services/waCloudApi");
        if (req.method === "GET") {
            const q = Object.fromEntries(new URL(req.url, "http://x").searchParams);
            const cek = wa.verifikasiWebhook(q);
            res.statusCode = cek.ok ? 200 : 403;
            res.setHeader("Content-Type", "text/plain");
            res.end(cek.ok ? cek.challenge : "forbidden");
            return;
        }
        let body = req.body;
        if (!body || typeof body !== "object") {
            let mentah = "";
            req.on("data", (c) => { mentah += c; });
            req.on("end", () => {
                try { body = JSON.parse(mentah || "{}"); } catch (e) { body = {}; }
                const acara = wa.bacaEvent(body);
                if (acara.length) console.log("WA webhook:", JSON.stringify(acara).slice(0, 500));
                res.statusCode = 200; res.end("ok");
            });
            return;
        }
        const acara = wa.bacaEvent(body);
        if (acara.length) console.log("WA webhook:", JSON.stringify(acara).slice(0, 500));
        res.statusCode = 200; res.end("ok");
        return;
    }
    if ((req.url || "").startsWith("/api/_notify")) {
        (async () => {
            const hasil = { gateway: "?", fonnte: "?", email: "?" };
            try {
                const wa = require("../nexshop-backend/config/whatsapp");
                const st = await wa.statusNotifikasi();
                hasil.gateway = st.gateway;
                hasil.fonnte = st.fonnte;
            } catch (e) { hasil.gateway = "error"; }
            try {
                const axios = require("../nexshop-backend/node_modules/axios");
                const r = await axios.get("https://api.brevo.com/v3/account", {
                    headers: { "api-key": process.env.BREVO_API_KEY || "" }, timeout: 8000
                });
                hasil.email = r.status === 200 ? "ok" : "http " + r.status;
            } catch (e) {
                const st = e.response && e.response.status;
                hasil.email = st === 401 ? "kunci ditolak / IP belum diizinkan" : (st ? "http " + st : "tidak terjangkau");
            }
            res.statusCode = 200;
            res.setHeader("Content-Type", "application/json");
            res.setHeader("Cache-Control", "no-store");
            res.end(JSON.stringify(hasil));
        })();
        return;
    }

    if ((req.url || "").startsWith("/api/_warm")) {
        const cron = req.headers["x-vercel-cron"];
        const key = (req.query && req.query.key) || "";
        if (!cron && key !== (process.env.WARM_KEY || "")) {
            res.statusCode = 403; res.end("forbidden"); return;
        }
        (async () => {
            const slugs = ["mobile-legends","free-fire","pubg-mobile","call-of-duty-mobile","genshin-impact","valorant","arena-of-valor","honor-of-kings"];
            const hasil = [];
            await Promise.all(slugs.map(async (slug) => {
                try {
                    const r = await fetch(`https://nexshop.cloud/api/topup/catalog/group/game/slug/${slug}`);
                    hasil.push(slug + ":" + r.status);
                } catch (e) { hasil.push(slug + ":err"); }
            }));
            res.statusCode = 200;
            res.setHeader("Content-Type", "application/json");
            res.setHeader("Cache-Control", "no-store");
            res.end(JSON.stringify({ ok: true, hasil }));
        })();
        return;
    }
    if ((req.url || "").startsWith("/api/_engine")) {
        const mesin = {};
        try { mesin.qris = require("../nexshop-backend/utils/qrisDinamis").mesin; } catch (e) { mesin.qris = "error"; }
        try { mesin.harga = require("../nexshop-backend/utils/resellerPricing").mesin; } catch (e) { mesin.harga = "error"; }
        try { mesin.telepon = require("../nexshop-backend/utils/phoneNumber").mesin; } catch (e) { mesin.telepon = "error"; }
        try { mesin.promo = require("../nexshop-backend/utils/promoDiscountSplit").mesin; } catch (e) { mesin.promo = "error"; }
        try { mesin.email = require("../nexshop-backend/utils/emailValidation").mesin; } catch (e) { mesin.email = "error"; }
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
