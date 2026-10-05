/**
 * Uji penyimpanan KYC lewat jalur SUNGGAHAN (controller), melewati captcha.
 *
 * Captcha tidak bisa dilewati dari uji otomatis — dan memang tidak boleh,
 * karena itu pelindung dari pendaftaran palsu. Jadi yang diuji di sini
 * adalah BAGIAN SETELAH captcha: apakah data wajah & KYC tersimpan.
 *
 * Caranya: panggil controller dengan req tiruan yang sudah lolos captcha.
 * Data uji dihapus di blok finally.
 */
"use strict";

const supabase = require("./config/db");

// Tiru req/res Express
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
            face_liveness_passed: true
        },
        headers: {},
        ip: "127.0.0.1",
        socket: { remoteAddress: "127.0.0.1" },
        // Tandai sudah lolos captcha supaya uji fokus ke penyimpanan
        captchaVerified: true,
        turnstileVerified: true
    };
    const res = buatRes();

    console.log(`  email uji: ${email}`);
    console.log("  memanggil resellerRegister (captcha ditandai lolos)...\n");

    try {
        await controller.resellerRegister(req, res);
    } catch (e) {
        console.log("  controller melempar error:", e.message.slice(0, 200));
    }

    console.log(`  HTTP ${res.statusCode}`);
    console.log(`  respons: ${JSON.stringify(res._data).slice(0, 300)}`);

    // Periksa hasil di DB
    const { data: user } = await supabase
        .from("users")
        .select("id, email, reseller_status")
        .eq("email", email)
        .maybeSingle();

    if (!user) {
        console.log("\n  USER TIDAK TERBUAT.");
        return;
    }

    const { data: app } = await supabase
        .from("reseller_applications")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

    console.log(`\n  ── HASIL PENYIMPANAN ──`);
    console.log(`  user      : id=${user.id} status=${user.reseller_status}`);
    console.log(`  pengajuan : ${app ? "ADA" : "TIDAK ADA"}`);
    if (app) {
        console.log(`  NIK       : ${app.nik ? "tersimpan" : "KOSONG"}`);
        console.log(`  KTP       : ${app.ktp_url || "KOSONG"}`);
        console.log(`  SELFIE    : ${app.selfie_url || "KOSONG"}`);
        console.log(`  skor wajah: ${app.face_match_score ?? "KOSONG"}`);
        console.log(`  liveness  : ${app.face_liveness_passed ?? "KOSONG"}`);
        console.log(`  waktu     : ${app.face_verified_at || "KOSONG"}`);
    }

    // Bersihkan
    await supabase.from("reseller_applications").delete().eq("user_id", user.id);
    await supabase.from("reseller_portal_accounts").delete().eq("user_id", user.id);
    await supabase.from("users").delete().eq("id", user.id);
    console.log("\n  data uji dibersihkan.");
})();
