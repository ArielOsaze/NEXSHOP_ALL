/**
 * UJI NYATA: kirim pendaftaran reseller lewat HTTP dan periksa apakah
 * data wajah benar-benar tersimpan di database.
 *
 * Ini menjawab keluhan "sudah kirim KYC tapi tidak masuk dashboard".
 *
 * Memakai user uji sementara yang DIHAPUS di blok finally.
 */
"use strict";

const supabase = require("./config/db");
const BASE = "http://127.0.0.1:3000";

(async () => {
    const email = `uji-kyc-${Date.now()}@mailinator.com`;
    const payload = {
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
        // captcha sengaja dilewati: uji ini fokus ke penyimpanan data
    };

    console.log(`  email uji: ${email}`);

    let res, data;
    try {
        res = await fetch(`${BASE}/api/reseller/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        data = await res.json().catch(() => ({}));
    } catch (e) {
        console.log("  GAGAL panggil endpoint:", e.message);
        process.exit(1);
    }

    console.log(`  HTTP ${res.status}`);
    console.log(`  respons: ${JSON.stringify(data).slice(0, 260)}`);

    // Cari user & pengajuan yang barusan dibuat
    const { data: user } = await supabase
        .from("users")
        .select("id, email, reseller_status")
        .eq("email", email)
        .maybeSingle();

    if (!user) {
        console.log("\n  USER TIDAK TERBUAT — pendaftaran gagal.");
        console.log("  Ini yang menyebabkan KYC tidak pernah masuk.");
        process.exit(1);
    }

    const { data: app } = await supabase
        .from("reseller_applications")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

    console.log(`\n  ── HASIL ──`);
    console.log(`  user dibuat   : id=${user.id} status=${user.reseller_status}`);
    console.log(`  pengajuan ada : ${app ? "YA" : "TIDAK"}`);
    if (app) {
        console.log(`  status        : ${app.status}`);
        console.log(`  nama          : ${app.fullname}`);
        console.log(`  NIK tersimpan : ${app.nik ? "YA (" + String(app.nik).slice(0, 4) + "****)" : "TIDAK"}`);
        console.log(`  KTP url       : ${app.ktp_url || "KOSONG"}`);
        console.log(`  SELFIE url    : ${app.selfie_url || "KOSONG"}`);
        console.log(`  skor wajah    : ${app.face_match_score ?? "KOSONG"}`);
        console.log(`  liveness      : ${app.face_liveness_passed ?? "KOSONG"}`);
        console.log(`  waktu wajah   : ${app.face_verified_at || "KOSONG"}`);
    }

    // Bersihkan
    if (app) await supabase.from("reseller_applications").delete().eq("user_id", user.id);
    await supabase.from("reseller_portal_accounts").delete().eq("user_id", user.id);
    await supabase.from("users").delete().eq("id", user.id);
    console.log(`\n  data uji dibersihkan.`);
})();
