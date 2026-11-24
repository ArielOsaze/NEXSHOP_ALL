/**
 * config/whatsapp.js — REPLACED from WAAPI to NexShop WA API (local Baileys server)
 *
 * Original: kirim notifikasi admin ke https://waapi.fyas.my.id/api/whatsapp/send-message
 * Sekarang : kirim ke WA API server (Baileys), URL/Key-nya diambil dari
 * getWaApiConfig() — utamakan yang tersimpan di dashboard (Settings > API
 * Keys), .env cuma fallback kalau field dashboard kosong. Jangan hardcode
 * WA_API_URL/WA_API_KEY di sini lagi, supaya admin bisa ganti dari dashboard
 * tanpa perlu edit .env di VPS.
 *
 * Notifikasi ini kirim ke ADMIN, pakai nomor yang dikonfig di Settings > API Keys
 * (waapi_target_number / NEXSHOP_ADMIN_WA_NUMBER).
 */

const axios = require("axios");
const { getWaApiConfig } = require("./settings");
const waCloud = require("../services/waCloudApi");

/**
 * Kirim notifikasi ke WhatsApp admin lewat WA API server.
 * Pesan dikirim sebagai custom message via /send-message endpoint.
 *
 * Pola & alasan silent-fail-nya sama persis kayak sebelumnya
 * (WAAPI/Fonnte): kalau gagal kirim WA, proses utama (order/topup)
 * JANGAN ikut gagal.
 */
async function sendWhatsAppNotification(message) {
    // Prioritas: Cloud API resmi kalau kredensialnya ada — tidak butuh
    // gateway lokal, tunnel, atau VPS.
    if (waCloud.aktif()) {
        try {
            const { targetNumber } = await getWaApiConfig();
            if (!targetNumber) { console.log("Nomor WA admin belum diisi."); return; }
            const r = await waCloud.kirimTeks(targetNumber, message);
            console.log("WA Cloud terkirim:", r.messageId || "ok");
        } catch (e) {
            console.log("WA Cloud gagal:", e.response?.data?.error?.message || e.message);
        }
        return;
    }

    let url, key, targetNumber;
    try {
        ({ url, key, targetNumber } = await getWaApiConfig());
    } catch (err) {
        console.log("Gagal ambil config WA API:", err.message);
        return;
    }

    if (!targetNumber) {
        console.log("⚠️ Nomor WA admin (waapi_target_number) belum diisi — notifikasi WhatsApp nonaktif");
        return;
    }

    // Jalur utama: gateway WA sendiri. Kalau tidak terjangkau (mis. backend
    // pindah ke Vercel sementara gateway di loopback VPS), pakai Fonnte
    // sebagai cadangan supaya notifikasi admin tidak hilang.
    // Di Vercel, alamat loopback tidak mungkin dijangkau. Langsung pakai
    // Fonnte supaya notifikasi tidak menunggu timeout 10 detik lebih dulu.
    const loopbackDiVercel = process.env.VERCEL && /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])/.test(url);
    if (loopbackDiVercel) {
        await kirimFonnte(message, targetNumber);
        return;
    }

    try {
        await axios.post(`${url}/send-message`, {
            phone: targetNumber,
            message: message
        }, {
            headers: {
                "Content-Type": "application/json",
                "X-API-Key": key
            },
            timeout: 10000
        });
    } catch (err) {
        console.log("Gagal kirim notifikasi WhatsApp (WA API):", err.response?.data || err.message);
        await kirimFonnte(message, targetNumber);
    }
}

async function kirimFonnte(message, targetNumber) {
    // Fonnte hanya dipakai kalau sengaja diaktifkan; default mati supaya
    // notifikasi tidak bergantung pada layanan pihak ketiga.
    if (process.env.FONNTE_ENABLED !== "1") return false;
    let token = "";
    try {
        const keys = await require("./settings").getApiKeys({ fresh: true });
        token = String(keys.fonnte_token || process.env.FONNTE_TOKEN || "").trim();
    } catch (e) {
        token = String(process.env.FONNTE_TOKEN || "").trim();
    }
    if (!token) {
        console.log("Fonnte tidak dikonfigurasi — notifikasi WhatsApp dilewati.");
        return false;
    }
    try {
        const r = await axios.post("https://api.fonnte.com/send",
            new URLSearchParams({ target: targetNumber, message }),
            { headers: { Authorization: token }, timeout: 15000 });
        const ok = !!(r.data && r.data.status);
        if (!ok) console.log("Fonnte menolak:", r.data && r.data.reason);
        return ok;
    } catch (e) {
        console.log("Fonnte gagal:", e.response?.data || e.message);
        return false;
    }
}

async function statusNotifikasi() {
    const hasil = { gateway: "tidak diketahui", cloud: waCloud.aktif() ? "siap" : "belum dikonfigurasi", fonnte: "tidak diketahui", email: "tidak diketahui" };
    try {
        const { url, key } = await getWaApiConfig();
        const r = await axios.get(`${url}/health`, { headers: { "X-API-Key": key }, timeout: 2500 });
        hasil.gateway = r.status === 200 && r.data && r.data.waConnected ? "terhubung" : "belum tertaut";
    } catch (e) {
        hasil.gateway = e.response ? "http " + e.response.status : "tidak terjangkau";
    }
    try {
        const keys = await require("./settings").getApiKeys({ fresh: true });
        hasil.fonnte = keys.fonnte_token ? "token ada" : "token kosong";
    } catch (e) {
        hasil.fonnte = "gagal baca konfigurasi";
    }
    return hasil;
}

module.exports = { sendWhatsAppNotification, statusNotifikasi };
