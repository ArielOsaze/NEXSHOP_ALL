"use strict";

/**
 * WhatsApp Cloud API (Meta) — jalur tanpa socket, cocok untuk Vercel.
 *
 * Bedanya dengan gateway Baileys: Meta yang menahan koneksi ke WhatsApp dan
 * mengirim event lewat webhook HTTPS. Function Vercel cukup mengirim request
 * biasa, jadi tidak butuh proses hidup 24 jam maupun tunnel.
 *
 * Kredensial diambil dari environment:
 *   WA_CLOUD_TOKEN       permanent access token (System User)
 *   WA_CLOUD_PHONE_ID    Phone Number ID
 *   WA_CLOUD_VERIFY_TOKEN string acak untuk verifikasi webhook
 */

const axios = require("axios");

const VERSI = process.env.WA_CLOUD_VERSION || "v21.0";

function konfigurasi() {
    return {
        token: String(process.env.WA_CLOUD_TOKEN || "").trim(),
        phoneId: String(process.env.WA_CLOUD_PHONE_ID || "").trim(),
        verifyToken: String(process.env.WA_CLOUD_VERIFY_TOKEN || "").trim()
    };
}

function aktif() {
    const k = konfigurasi();
    return !!(k.token && k.phoneId);
}

/** Nomor tujuan Cloud API: digit saja, tanpa + dan tanpa 0 depan. */
function nomorTujuan(phone) {
    const digit = String(phone || "").replace(/[^0-9]/g, "");
    if (!digit) return "";
    if (digit.startsWith("62")) return digit;
    if (digit.startsWith("0")) return "62" + digit.slice(1);
    if (digit.startsWith("8")) return "62" + digit;
    return digit;
}

async function kirimTeks(phone, message) {
    const k = konfigurasi();
    if (!k.token || !k.phoneId) throw new Error("WhatsApp Cloud API belum dikonfigurasi");
    const tujuan = nomorTujuan(phone);
    if (!tujuan) throw new Error("Nomor tujuan tidak valid");

    const r = await axios.post(
        `https://graph.facebook.com/${VERSI}/${k.phoneId}/messages`,
        {
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: tujuan,
            type: "text",
            text: { preview_url: false, body: String(message).slice(0, 4096) }
        },
        {
            headers: { Authorization: `Bearer ${k.token}`, "Content-Type": "application/json" },
            timeout: 15000
        }
    );
    const id = r.data && r.data.messages && r.data.messages[0] && r.data.messages[0].id;
    return { ok: true, messageId: id || null };
}

/** Verifikasi webhook (GET) sesuai protokol Meta. */
function verifikasiWebhook(query) {
    const k = konfigurasi();
    const mode = query["hub.mode"];
    const token = query["hub.verify_token"];
    const challenge = query["hub.challenge"];
    if (mode === "subscribe" && k.verifyToken && token === k.verifyToken) {
        return { ok: true, challenge: String(challenge || "") };
    }
    return { ok: false };
}

/**
 * Ringkas event webhook menjadi bentuk internal.
 * Status pesan: sent / delivered / read / failed.
 */
function bacaEvent(body) {
    const hasil = [];
    const entri = (body && body.entry) || [];
    for (const e of entri) {
        for (const perubahan of e.changes || []) {
            const v = perubahan.value || {};
            for (const pesan of v.messages || []) {
                hasil.push({
                    jenis: "masuk",
                    dari: pesan.from || null,
                    teks: (pesan.text && pesan.text.body) || "",
                    waktu: pesan.timestamp || null,
                    id: pesan.id || null
                });
            }
            for (const st of v.statuses || []) {
                hasil.push({
                    jenis: "status",
                    id: st.id || null,
                    status: st.status || null,
                    ke: st.recipient_id || null,
                    waktu: st.timestamp || null
                });
            }
        }
    }
    return hasil;
}

module.exports = { aktif, kirimTeks, verifikasiWebhook, bacaEvent, nomorTujuan };
