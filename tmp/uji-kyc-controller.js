/**
 * Uji penyimpanan KYC lewat controller sungguhan.
 *
 * Captcha di halaman ini adalah pelindung dari pendaftaran palsu dan
 * TIDAK boleh dilewati di produksi. Untuk uji ini, modul
 * turnstileService diganti tiruan yang selalu menjawab "lolos" —
 * HANYA di proses uji ini, di memori, tanpa mengubah berkas apa pun.
 *
 * Jadi yang diuji adalah bagian SETELAH captcha: apakah data wajah & KYC
 * benar-benar tersimpan. Itu pertanyaan yang perlu dijawab.
 */
"use strict";

const path = require("path");

// Ganti turnstileService dengan tiruan yang selalu lolos.
const jalurTurnstile = require.resolve("./services/turnstileService");
require.cache[jalurTurnstile] = {
    id: jalurTurnstile,
    filename: jalurTurnstile,
    loaded: true,
    exports: {
        getTurnstileConfig: async () => ({ secretKey: "uji", siteKey: "uji" }),
        isTurnstileRequired: async () => true,
        verifyTurnstile: async () => ({ ok: true })
    }
};

const supabase = require("./config/db");

function buatRes() {
    return {
        statusCode: 200,
        _data: null,
        status(k) { this.statusCode = k; return this; },
        json(d) { this._data = d; return this; }
    };
}

(async () => {
    const controller = require("./controllers/resellerController");

    const email = `uji-kyc-${Date.now()}@mailinator.com`;
    const req = {
        body: {
            email,
            password: "UjiKyc12345!",
            fullname: "Uji KYC Otomatis",
            whatsapp: "081234567890",
            nik: "1234567890123456",
            store_name: "Toko Uji",
            channel: "Website Sendiri (API/Integrasi)",
            monthly_estimate: "5000000",
            note: "uji otomatis",
            ktp_url: "kyc:kyc/uji/ktp-uji.bin",
            selfie_url: "kyc:kyc/uji/selfie-uji.bin",
            face_match_score: 54,
            face_liveness_passed: true,
            captcha_token: "uji"
        },
        headers: {},
        ip: "127.0.0.1",
        socket: { remoteAddress: "127.0.0.1" }
    };
    const res = buatRes();

    console.log(`  email uji: ${email}\n`);
    try {
        await controller.resellerRegister(req, res);
    } catch (e) {
        console.log("  controller melempar error:", e.message.slice(0, 200));
    }

    console.log(`  HTTP ${res.statusCode}`);
    console.log(`  respons: ${JSON.stringify(res._data).slice(0, 280)}`);

    const { data: user } = await supabase
        .from("users").select("id, email, reseller_status").eq("email", email).maybeSingle();

    if (!user) {
        console.log("\n  USER TIDAK TERBUAT.");
        return;
    }

    const { data: app } = await supabase
        .from("reseller_applications").select("*").eq("user_id", user.id).maybeSingle();

    console.log(`\n  ── HASIL PENYIMPANAN ──`);
    console.log(`  user      : id=${user.id} status=${user.reseller_status}`);
    console.log(`  pengajuan : ${app ? "ADA" : "TIDAK ADA"}`);
    if (app) {
        console.log(`  status    : ${app.status}`);
        console.log(`  NIK       : ${app.nik ? "tersimpan" : "KOSONG"}`);
        console.log(`  KTP       : ${app.ktp_url || "KOSONG"}`);
        console.log(`  SELFIE    : ${app.selfie_url || "KOSONG"}`);
        console.log(`  skor wajah: ${app.face_match_score ?? "KOSONG"}`);
        console.log(`  liveness  : ${app.face_liveness_passed ?? "KOSONG"}`);
        console.log(`  waktu     : ${app.face_verified_at || "KOSONG"}`);
    }

    await supabase.from("reseller_applications").delete().eq("user_id", user.id);
    await supabase.from("reseller_portal_accounts").delete().eq("user_id", user.id);
    await supabase.from("users").delete().eq("id", user.id);
    console.log("\n  data uji dibersihkan.");
})();
