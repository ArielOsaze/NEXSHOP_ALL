"use strict";

const { getRuntimeConfig } = require("./runtimeConfigService");
const { parseOwnerList } = require("../utils/orderMode");

// ===========================================================
// PEMBACA DAFTAR PEMILIK TOKO
//
// Sumber utama: konfigurasi runtime (tabel runtime_config), yang diisi
// lewat dashboard admin → Pengaturan Toko → Login & Captcha → "Email
// Pemilik Toko". Ini menghindari keharusan mengedit .env di VPS lalu
// restart backend hanya untuk mengubah daftar pemilik.
//
// Fallback: env NEXSHOP_OWNER_EMAILS, dipakai saat konfigurasi runtime
// belum diisi (atau database sedang tidak bisa dibaca).
//
// Fail closed: kalau dua-duanya kosong, tidak ada yang dianggap pemilik
// dan seluruh fitur test order mati.
// ===========================================================

async function getOwnerEmails() {
    try {
        const config = await getRuntimeConfig();
        const fromDashboard = parseOwnerList(config?.NEXSHOP_OWNER_EMAILS);
        if (fromDashboard.length) return fromDashboard;
    } catch (err) {
        console.warn("getOwnerEmails: gagal membaca konfigurasi runtime, memakai env:", err.message || err);
    }
    return parseOwnerList(process.env.NEXSHOP_OWNER_EMAILS);
}

module.exports = { getOwnerEmails };
