"use strict";
/**
 * newsPushController.js
 * Endpoint notifikasi Web Push untuk portal berita NexShop News.
 *
 * ARAHAN PEMILIK TOKO (verbatim):
 *   "notif berita dr atas gitu langsung dr web apa bisa"
 *   "jd notif di hp masuk dr web"
 *
 * CARA KERJA
 *   1. Peramban pengunjung mendaftarkan service worker lalu membuat
 *      langganan push (PushSubscription) — langganan itu berisi endpoint
 *      milik layanan push peramban (Chrome/Firefox/Safari).
 *   2. Langganan dikirim ke sini dan disimpan.
 *   3. Saat ada berita baru, server mengirim pesan ke endpoint itu; layanan
 *      push meneruskannya ke HP pengunjung sebagai notifikasi sistem —
 *      muncul di layar HP walaupun situs sedang tidak dibuka.
 *
 * KEAMANAN
 *   - Endpoint publik; pembatasan laju ditangani middleware server.
 *   - Hanya menerima bentuk langganan yang benar (endpoint https + kunci
 *     p256dh/auth). Tidak ada data lain yang disimpan.
 *   - Kunci publik VAPID boleh diketahui umum (memang untuk itu); kunci
 *     privat TIDAK pernah keluar dari server.
 */

const store = require("../services/newsPushStore");

const MAKS_PANJANG_ENDPOINT = 1000;

function validLangganan(sub) {
    if (!sub || typeof sub !== "object") return "Langganan kosong.";
    const endpoint = String(sub.endpoint || "");
    if (!/^https:\/\//i.test(endpoint)) return "Endpoint langganan tidak valid.";
    if (endpoint.length > MAKS_PANJANG_ENDPOINT) return "Endpoint langganan terlalu panjang.";
    const keys = sub.keys || {};
    if (!String(keys.p256dh || "") || !String(keys.auth || "")) return "Kunci langganan tidak lengkap.";
    return null;
}

/**
 * GET /api/news/push-config
 * Kunci publik VAPID untuk peramban. Aman diketahui umum.
 */
exports.config = async (req, res) => {
    const publicKey = String(process.env.VAPID_PUBLIC_KEY || "").trim();
    return res.json({
        success: true,
        enabled: Boolean(publicKey),
        publicKey: publicKey || null
    });
};

/**
 * POST /api/news/push-subscribe
 * Body: { subscription: { endpoint, keys: { p256dh, auth } }, name? }
 */
exports.subscribe = async (req, res) => {
    try {
        const sub = req.body?.subscription;
        const galat = validLangganan(sub);
        if (galat) return res.status(400).json({ success: false, message: galat });

        store.tambahLangganan({
            endpoint: String(sub.endpoint),
            keys: { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) },
            name: req.body?.name,
            ua: req.headers["user-agent"]
        });

        return res.json({ success: true, message: "Notifikasi berita aktif di perangkat ini." });
    } catch (err) {
        console.error("newsPush.subscribe error:", err);
        return res.status(500).json({ success: false, message: "Server gagal menyimpan langganan notifikasi." });
    }
};

/**
 * POST /api/news/push-unsubscribe
 * Body: { endpoint }
 */
exports.unsubscribe = async (req, res) => {
    try {
        const endpoint = String(req.body?.endpoint || "");
        if (!endpoint) return res.status(400).json({ success: false, message: "Endpoint tidak boleh kosong." });
        const jumlah = store.hapusLangganan(endpoint);
        return res.json({ success: true, message: jumlah ? "Notifikasi berita dimatikan." : "Langganan tidak ditemukan." });
    } catch (err) {
        console.error("newsPush.unsubscribe error:", err);
        return res.status(500).json({ success: false, message: "Server gagal mematikan langganan." });
    }
};

/** Dipakai pengelola: berapa perangkat yang berlangganan notifikasi. */
exports.jumlah = async (req, res) => {
    const data = store.baca();
    return res.json({ success: true, jumlah: data.pushSubscriptions.length, terakhirPush: data.terakhirPush });
};
