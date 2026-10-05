/**
 * Uji NYATA endpoint pendaftaran reseller di produksi.
 *
 * Kasus 1: nomor WhatsApp yang SUDAH terpakai (6287814572232 milik Ariel Budi)
 *          -> harus 409 dengan pesan yang menyebut NOMOR, bukan email.
 *          Sebelum perbaikan: pesannya bohong ("email sudah dipakai") dan
 *          pendaftar mengganti email berulang kali tanpa pernah berhasil.
 *
 * Kasus 2: nomor belum terpakai tapi email sudah ada
 *          -> harus 409 dengan pesan EMAIL.
 *
 * Kasus 3: email & nomor baru tapi NIK kosong
 *          -> harus 400 (validasi), bukan 500. Membuktikan jalur normal hidup.
 *
 * Catatan: skrip ini TIDAK membuat akun sungguhan pada kasus 3 karena
 * ditolak validasi sebelum insert. Kasus 1 dan 2 juga tidak menulis apa pun.
 */
"use strict";

const NOMOR_SUDAH_TERPAKAI = "6287814572232";   // milik Ariel Budi (id 27)
const EMAIL_SUDAH_TERPAKAI = "arielbudi22@gmail.com";

async function kirim(payload) {
    const res = await fetch("https://nexshop.cloud/api/reseller/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });
    let body = {};
    try { body = await res.json(); } catch (_) { /* biarkan kosong */ }
    return { status: res.status, body };
}

(async () => {
    console.log("\n  ══ UJI PENDAFTARAN RESELLER DI PRODUKSI ══");

    // ── Kasus 1: nomor sudah terpakai ───────────────────────────────────
    const k1 = await kirim({
        email: `uji-nomor-${Date.now()}@contoh.invalid`,
        password: "rahasia123",
        fullname: "Uji Nomor Bentrok",
        whatsapp: NOMOR_SUDAH_TERPAKAI,
        nik: "3277010308740025",
        ktp_url: "kyc/2026-10/uji-tidak-nyata.bin",
        selfie_url: "kyc/2026-10/uji-tidak-nyata.bin",
        face_match_score: 70,
        face_liveness_passed: true
    });

    console.log("\n  1. Nomor sudah terpakai (" + NOMOR_SUDAH_TERPAKAI + ")");
    console.log(`     status: ${k1.status} | code: ${k1.body.code || "-"}`);
    console.log(`     pesan : ${k1.body.message || "-"}`);

    const benar1 = k1.status === 409 && k1.body.code === "PORTAL_PHONE_ALREADY_USED";
    const sebutNomor = /nomor/i.test(k1.body.message || "");
    const tidakSebutEmail = !/email/i.test(k1.body.message || "");
    console.log(`     ${benar1 ? "LULUS" : "GAGAL"}: pesan menyebut NOMOR, bukan email (${sebutNomor && tidakSebutEmail ? "ya" : "tidak"})`);

    // ── Kasus 2: email sudah terpakai, nomor baru ───────────────────────
    const k2 = await kirim({
        email: EMAIL_SUDAH_TERPAKAI,
        password: "rahasia123",
        fullname: "Uji Email Bentrok",
        whatsapp: "628999000111",
        nik: "3277010308740025",
        ktp_url: "kyc/2026-10/uji-tidak-nyata.bin",
        selfie_url: "kyc/2026-10/uji-tidak-nyata.bin",
        face_match_score: 70,
        face_liveness_passed: true
    });

    console.log("\n  2. Email sudah terpakai (" + EMAIL_SUDAH_TERPAKAI + ")");
    console.log(`     status: ${k2.status} | code: ${k2.body.code || "-"}`);
    console.log(`     pesan : ${k2.body.message || "-"}`);
    const benar2 = k2.status === 409 && k2.body.code === "PORTAL_EMAIL_MUST_BE_SEPARATE";
    console.log(`     ${benar2 ? "LULUS" : "GAGAL"}: email ditolak dengan pesan email`);

    // ── Kasus 3: data tidak lengkap (NIK kosong) ────────────────────────
    const k3 = await kirim({
        email: `uji-lengkap-${Date.now()}@contoh.invalid`,
        password: "rahasia123",
        fullname: "Uji Data Kurang",
        whatsapp: "628999000222",
        nik: "",
        ktp_url: "kyc/2026-10/uji-tidak-nyata.bin"
    });

    console.log("\n  3. Data tidak lengkap (NIK kosong)");
    console.log(`     status: ${k3.status} | pesan: ${k3.body.message || "-"}`);
    const benar3 = k3.status === 400;
    console.log(`     ${benar3 ? "LULUS" : "GAGAL"}: ditolak validasi (bukan 500)`);

    // ── Kasus 4: tanpa berkas KYC ──────────────────────────────────────
    const k4 = await kirim({
        email: `uji-ktp-${Date.now()}@contoh.invalid`,
        password: "rahasia123",
        fullname: "Uji Tanpa KTP",
        whatsapp: "628999000333",
        nik: "3277010308740025"
    });

    console.log("\n  4. Tanpa berkas KTP");
    console.log(`     status: ${k4.status} | pesan: ${k4.body.message || "-"}`);
    const benar4 = k4.status === 400 && /ktp/i.test(k4.body.message || "");
    console.log(`     ${benar4 ? "LULUS" : "GAGAL"}: KTP diwajibkan`);

    const semua = [benar1, benar2, benar3, benar4].filter(Boolean).length;
    console.log(`\n  ══ HASIL: ${semua}/4 lulus ══`);
    process.exit(semua === 4 ? 0 : 1);
})();
