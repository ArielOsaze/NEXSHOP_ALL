"use strict";

/**
 * Sesi GoBiz (GoPay Merchant) di sisi server.
 *
 * Login memakai OTP: nomor HP merchant → kode OTP → access token. Setelah itu
 * riwayat transaksi bisa dibaca langsung dari API merchant tanpa HP dan tanpa
 * aplikasi notifier. Sesi disimpan di berkas lokal (server yang menjalankan
 * poller), bukan di browser.
 *
 * Peringatan: ini API internal GoBiz, bukan API publik resmi. Bisa berubah
 * sewaktu-waktu; jangan jadikan satu-satunya sumber kebenaran untuk nominal
 * besar.
 */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const axios = require("axios");

const store = require("./gobizStore");
const OTP_URL = "https://api.gobiz.co.id/goid/login/request";
const TOKEN_URL = "https://api.gobiz.co.id/goid/token";
const CONFIG_URL = "https://api.gobiz.co.id/goresto/v5/public/users/config";
const TRX_URL = "https://api.gojekapi.com/merchant-analytics/v2/merchants/transactions";

function uuid() {
    return crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString("hex");
}

function normPhone(raw) {
    let d = String(raw || "").replace(/\D/g, "");
    if (d.startsWith("62")) d = d.slice(2);
    if (d.startsWith("0")) d = d.slice(1);
    return d;
}

function baseHeaders(deviceId) {
    return {
        accept: "application/json, text/plain, */*",
        "accept-language": "id",
        "authentication-type": "go-id",
        "content-type": "application/json",
        "gojek-country-code": "ID",
        "gojek-timezone": "Asia/Jakarta",
        origin: "https://portal.gofoodmerchant.co.id",
        referer: "https://portal.gofoodmerchant.co.id/",
        "user-agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36",
        "x-appid": "go-biz-web-dashboard",
        "x-appversion": "platform-v3.111.0-1708bc9a",
        "x-deviceos": "Web",
        "x-phonemake": "Windows 10 64-bit",
        "x-phonemodel": "Chrome 150.0.0.0 on Windows 10 64-bit",
        "x-platform": "Web",
        "x-uniqueid": deviceId,
        "x-user-locale": "en-GB",
        "x-user-type": "merchant"
    };
}

async function simpanSesi(sesi) {
    await store.simpan(sesi);
}

async function bacaSesi() {
    return store.baca();
}

async function hapusSesi() {
    await store.hapus();
}

async function requestOtp(phoneRaw) {
    const phone = normPhone(phoneRaw);
    if (!/^8\d{7,13}$/.test(phone)) {
        const e = new Error("Nomor HP tidak valid. Contoh: 08xxxxxxxxxx");
        e.status = 400;
        throw e;
    }
    const deviceId = uuid();
    let res;
    try {
        res = await axios.post(
            OTP_URL,
            { client_id: "go-biz-web-new", phone_number: phone, country_code: "62" },
            { headers: baseHeaders(deviceId), timeout: 20000 }
        );
    } catch (err) {
        const e = new Error(
            err.response?.status === 429
                ? "GoBiz membatasi permintaan OTP. Tunggu beberapa menit."
                : "GoBiz menolak permintaan OTP. Periksa nomor merchant."
        );
        e.status = err.response?.status === 429 ? 429 : 502;
        throw e;
    }
    const data = res.data?.data || res.data || {};
    const otpToken = data.otp_token || data.login_token;
    if (!otpToken) {
        const e = new Error("Respons OTP GoBiz tidak dikenali.");
        e.status = 502;
        throw e;
    }
    return { phone, otpToken, deviceId, expiresIn: Number(data.expires_in || 720) };
}

async function verifyOtp({ phone, otp, otpToken, deviceId }) {
    const bersih = normPhone(phone);
    if (!/^\d{4,8}$/.test(String(otp || ""))) {
        const e = new Error("Kode OTP tidak valid.");
        e.status = 400;
        throw e;
    }
    let res;
    try {
        res = await axios.post(
            TOKEN_URL,
            { client_id: "go-biz-web-new", grant_type: "otp", data: { otp: String(otp), otp_token: otpToken } },
            { headers: baseHeaders(deviceId), timeout: 20000 }
        );
    } catch (err) {
        const e = new Error(
            err.response?.status === 401 || err.response?.status === 400
                ? "OTP salah atau kedaluwarsa. Minta OTP baru."
                : "GoBiz gagal memverifikasi OTP."
        );
        e.status = 401;
        throw e;
    }
    const token = res.data?.data || res.data || {};
    if (!token.access_token) {
        const e = new Error("GoBiz tidak mengembalikan access token.");
        e.status = 502;
        throw e;
    }

    let merchantId = null;
    let namaOutlet = "GoPay Merchant";
    try {
        const cfg = await axios.get(CONFIG_URL, {
            headers: {
                ...baseHeaders(deviceId),
                Authorization: `Bearer ${token.access_token}`
            },
            timeout: 15000
        });
        const d = cfg.data?.data || cfg.data || {};
        const m = d.merchant || d.merchants?.[0] || d.restaurants?.[0];
        merchantId = m?.id ? String(m.id) : null;
        namaOutlet = m?.name || m?.brand_name || namaOutlet;
    } catch { /* metadata opsional */ }

    const sesi = {
        phone_number: "+62" + bersih,
        merchant_id: merchantId,
        outlet_name: namaOutlet,
        device_id: deviceId,
        access_token: token.access_token,
        refresh_token: token.refresh_token || null,
        expires_at: new Date(Date.now() + Number(token.expires_in || 86400) * 1000).toISOString()
    };
    await simpanSesi(sesi);
    return sesi;
}

// Perpanjang token memakai refresh_token. GoBiz memberi umur token ~24 jam;
// tanpa ini poller mati sendiri besok pagi.
async function segarkanSesi() {
    const sesi = await bacaSesi();
    if (!sesi || !sesi.refresh_token) return null;
    try {
        const res = await axios.post(
            TOKEN_URL,
            {
                client_id: "go-biz-web-new",
                grant_type: "refresh_token",
                data: {
                    refresh_token: sesi.refresh_token,
                    phone_number: normPhone(sesi.phone_number),
                    country_code: "62"
                }
            },
            { headers: baseHeaders(sesi.device_id), timeout: 20000 }
        );
        const t = res.data?.data || res.data || {};
        if (!t.access_token) return null;
        const baru = {
            ...sesi,
            access_token: t.access_token,
            refresh_token: t.refresh_token || sesi.refresh_token,
            expires_at: new Date(Date.now() + Number(t.expires_in || 86400) * 1000).toISOString()
        };
        await simpanSesi(baru);
        console.log("[gobiz] token diperpanjang sampai", baru.expires_at);
        return baru;
    } catch (e) {
        console.log("[gobiz] refresh gagal:", e.response?.status || e.message);
        return null;
    }
}

async function ambilTransaksi({ menit = 90, sudahRefresh = false } = {}) {
    const sesi = await bacaSesi();
    if (!sesi) {
        const e = new Error("Sesi GoBiz belum ada. Login lewat halaman GoBiz dulu.");
        e.status = 401;
        throw e;
    }
    const now = new Date();
    const mulai = new Date(now.getTime() - menit * 60 * 1000).toISOString();
    const selesai = new Date(now.getTime() + 2 * 60 * 1000).toISOString();

    let res;
    try {
        res = await axios.get(TRX_URL, {
        headers: { ...baseHeaders(sesi.device_id), Authorization: `Bearer ${sesi.access_token}` },
        params: {
            from: 0,
            size: 50,
            statuses: "SETTLEMENT,CAPTURE,REFUND,PARTIAL_REFUND",
            payment_types: "QRIS,GOPAY,OFFLINE_CREDIT_CARD,OFFLINE_DEBIT_CARD,CREDIT_CARD",
            start_time: mulai,
            end_time: selesai,
            merchant_ids: sesi.merchant_id || ""
        },
            timeout: 20000
        });
    } catch (err) {
        if (err.response?.status === 401 && !sudahRefresh) {
            const baru = await segarkanSesi();
            if (baru) return ambilTransaksi({ menit, sudahRefresh: true });
        }
        throw err;
    }

    const isi = res.data?.data || res.data || {};
    const daftar = isi.transactions || isi.data || isi.items || [];
    return daftar.map((t) => {
        const mentah =
            t.gross_amount ?? t.real_gross_amount ?? (typeof t.amount === "object" ? t.amount?.value : t.amount);
        const angka = Number(String(mentah ?? "").replace(/[^0-9]/g, "")) || 0;
        // merchant-analytics mengirim gross_amount dalam SEN (x100), bukan rupiah.
        // Contoh nyata: 162900 = Rp 1.629.
        const rupiah = Math.round(angka / 100);
        return {
            id: t.id || t.transaction_id || t.reference_id || null,
            waktu: t.transaction_time || t.settlement_time || t.created_at || null,
            status: String(t.transaction_status || t.status || t.payment_status || "").toUpperCase(),
            nominal: rupiah,
            mentah: angka
        };
    });
}

async function cocokkanPembayaran({ menit = 90, orderId = null } = {}) {
    const topupController = require("../controllers/topupController");
    const supabase = require("../config/db");
    const daftar = await ambilTransaksi({ menit });
    const lunas = daftar.filter((t) => ["SETTLEMENT", "CAPTURE"].includes(t.status));

    const sejak = new Date(Date.now() - menit * 60 * 1000).toISOString();
    let kueri = supabase
        .from("topup_orders")
        .select("id,harga,created_at")
        .eq("status", "pending")
        .eq("payment_method", "qris_statis")
        .gte("created_at", sejak);
    if (orderId) kueri = kueri.eq("id", orderId);
    const { data: order } = await kueri;

    // Transaksi yang sudah pernah dipakai order lain tidak boleh dipakai lagi.
    const { data: terpakai } = await supabase
        .from("topup_orders")
        .select("payment_no")
        .like("payment_no", "gobiz:%")
        .gte("created_at", sejak);
    const sudahDipakai = new Set((terpakai || []).map((o) => String(o.payment_no).replace("gobiz:", "")));

    const hasil = [];
    for (const trx of lunas) {
        if (trx.id && sudahDipakai.has(String(trx.id))) continue;
        const kandidat = (order || []).filter((o) => Number(o.harga) === Number(trx.nominal));
        if (!kandidat.length) continue;
        kandidat.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
        const target = kandidat[0];
        const r = await topupController.tandaiLunasGobiz(target.id, trx.nominal, "GoBiz " + (trx.id || ""), trx.id);
        if (r.ok) {
            hasil.push(r);
            order.splice(order.indexOf(target), 1);
            if (trx.id) sudahDipakai.add(String(trx.id));
        }
    }
    return { diperiksa: daftar.length, lunas: lunas.length, dicocokkan: hasil.length };
}

module.exports = { requestOtp, verifyOtp, ambilTransaksi, cocokkanPembayaran, bacaSesi, hapusSesi };
