"use strict";

/**
 * Proxy gambar: mengambil logo operator dari CDN supplier, mengecilkan ke
 * lebar yang diminta, lalu mengirim WebP. Kualitas visual tetap, byte jauh
 * lebih kecil. Hanya host yang diizinkan (cegah SSRF).
 */

const express = require("express");
const sharp = require("sharp");

const router = express.Router();
const cache = new Map();
const HOST = /(^|\.)(aplikasikreasi\.id|duniagames\.co\.id|wikimedia\.org|kompas\.com|detik\.net|promediateknologi\.id|tapimg\.net|pinimg\.com|googleusercontent\.com)$/i;

router.get("/", async (req, res) => {
    const target = String(req.query.u || "");
    const lebar = Math.min(Math.max(Number(req.query.w) || 96, 24), 640);
    let u;
    try { u = new URL(target); } catch (e) { return res.status(400).send("url"); }
    if (!/^https?:$/.test(u.protocol) || !HOST.test(u.hostname)) return res.status(403).send("host");

    const kunci = lebar + "|" + u.href;
    if (cache.has(kunci)) {
        res.set("Content-Type", "image/webp");
        res.set("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=604800");
        return res.send(cache.get(kunci));
    }

    try {
        const ac = new AbortController();
        const t = setTimeout(() => ac.abort(), 8000);
        const r = await fetch(u.href, { signal: ac.signal, headers: { "User-Agent": "Mozilla/5.0 NexShopImageProxy" } });
        clearTimeout(t);
        if (!r.ok) return res.status(502).send("upstream " + r.status);
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length > 5 * 1024 * 1024) return res.status(413).send("besar");
        // CDN supplier kadang mengirim gambar valid sebagai application/octet-stream
        // (.jfif), jadi keputusan gambar/tidak diambil dari hasil decode sharp.
        let hasil;
        try {
            hasil = await sharp(buf).resize({ width: lebar, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
        } catch (e) {
            return res.status(415).send("bukan gambar");
        }
        if (cache.size > 300) cache.clear();
        cache.set(kunci, hasil);
        res.set("Content-Type", "image/webp");
        res.set("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=604800");
        res.send(hasil);
    } catch (e) {
        res.status(502).send("gagal");
    }
});

module.exports = router;
