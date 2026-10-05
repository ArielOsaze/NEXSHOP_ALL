/**
 * sim44 — UJI PENDAFTARAN RESELLER: NOMOR WHATSAPP BENTROK
 * =========================================================
 *
 * Menguji CONTROLLER resellerRegister yang benar-benar berjalan di produksi.
 *
 * MASALAH YANG DIPERBAIKI
 * -----------------------
 * Log produksi menunjukkan pendaftaran gagal berulang kali:
 *
 *     resellerRegister insert portal identity error:
 *       code: '23505'
 *       details: 'Key (phone)=(6287814572232) already exists.'
 *       message: 'duplicate key value violates unique constraint users_phone_key'
 *
 * Nomor itu sudah dipakai reseller lama. Tapi controller hanya memeriksa
 * bentrok EMAIL lebih dulu, lalu mengembalikan pesan \"Email tersebut baru
 * saja dipakai akun lain\" untuk SEMUA galat 23505 — termasuk saat yang
 * bentrok adalah NOMOR. Akibatnya pendaftar mengganti emailnya berulang
 * kali dan selalu gagal, tanpa pernah tahu sebabnya. Pengajuan tidak
 * pernah masuk ke dashboard admin.
 *
 * YANG DIUJI DI SINI
 * ------------------
 *   1. Nomor sudah terpakai -> 409 PORTAL_PHONE_ALREADY_USED, pesannya
 *      menyebut NOMOR dan TIDAK menyebut email.
 *   2. Email sudah terpakai -> 409 PORTAL_EMAIL_MUST_BE_SEPARATE.
 *   3. Email & nomor bebas -> lolos sampai insert (bukan 409).
 *   4. Kalau insert tetap gagal 23505 karena phone (balapan), pesannya
 *      juga harus menyebut nomor — bukan email.
 *   5. Pendaftaran yang lolos harus MENULIS ke reseller_applications
 *      supaya muncul di dashboard admin.
 *
 * Cara kerja: modul supabase DIGANTI stub lewat require.cache, dan Turnstile
 * dianggap lolos (tidak diuji di sini — itu sudah punya uji sendiri).
 * Jadi tidak ada akun sungguhan yang dibuat.
 *
 * Jalankan: node regtest/sim44_reseller_register_phone.js
 */

"use strict";

const path = require("path");

// ── Keadaan uji ─────────────────────────────────────────────────────
let penggunaDenganEmail = [];      // hasil query users by email
let penggunaDenganNomor = [];      // hasil query users by phone
let galatInsertUser = null;        // galat yang dipaksa muncul saat insert
let aplikasiDitulis = [];          // catatan tulisan ke reseller_applications
let urutanPanggilan = [];          // membuktikan nomor diperiksa SEBELUM insert

// ── Stub supabase ───────────────────────────────────────────────────
// Controller memakai pola rantai: supabase.from(t).select(...).eq(...).maybeSingle()
function buatQuery(namaTabel) {
    const q = {
        _tabel: namaTabel,
        _filter: {},
        select() { return q; },
        insert(baris) {
            urutanPanggilan.push(`insert:${namaTabel}`);
            if (namaTabel === "users") {
                if (galatInsertUser) return { data: null, error: galatInsertUser, select: () => ({ maybeSingle: async () => ({ data: null, error: galatInsertUser }) }) };
                return {
                    select: () => ({
                        maybeSingle: async () => ({
                            data: { id: 9001, email: baris[0].email, fullname: baris[0].fullname, role: "user" },
                            error: null
                        })
                    })
                };
            }
            if (namaTabel === "reseller_portal_accounts") {
                return { select: () => ({ maybeSingle: async () => ({ data: { id: 5001 }, error: null }) }) };
            }
            if (namaTabel === "reseller_applications") {
                aplikasiDitulis.push(baris[0]);
                return { select: () => ({ maybeSingle: async () => ({ data: { id: 7001 }, error: null }) }) };
            }
            return { select: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) };
        },
        update(baris) {
            urutanPanggilan.push(`update:${namaTabel}`);
            if (namaTabel === "reseller_applications") aplikasiDitulis.push(baris);
            return { eq: () => ({ eq: async () => ({ data: null, error: null }) }) };
        },
        delete() { return { eq: async () => ({ data: null, error: null }) }; },
        eq(kolom, nilai) {
            q._filter[kolom] = nilai;
            if (namaTabel === "users" && kolom === "phone") urutanPanggilan.push("cek_nomor");
            if (namaTabel === "users" && kolom === "email") urutanPanggilan.push("cek_email");
            return q;
        },
        limit() { return q; },
        order() { return q; },
        async maybeSingle() {
            if (namaTabel === "users" && q._filter.phone !== undefined) {
                return { data: penggunaDenganNomor.length ? penggunaDenganNomor[0] : null, error: null };
            }
            if (namaTabel === "users" && q._filter.email !== undefined) {
                return { data: penggunaDenganEmail.length ? penggunaDenganEmail[0] : null, error: null };
            }
            if (namaTabel === "reseller_applications") return { data: null, error: null };
            return { data: null, error: null };
        }
    };
    return q;
}

const supabaseStub = {
    from: (t) => buatQuery(t),
    rpc: async () => ({ data: null, error: null })
};

// Stub supabase SEBELUM controller dimuat
const jalurSupabase = require.resolve(path.join(__dirname, "..", "config", "db"));
require.cache[jalurSupabase] = {
    id: jalurSupabase,
    filename: jalurSupabase,
    loaded: true,
    exports: supabaseStub
};

// Stub verifikasi Turnstile: selalu lolos (bukan yang diuji di sini)
const jalurTurnstile = require.resolve(path.join(__dirname, "..", "services", "turnstileService"));
require.cache[jalurTurnstile] = {
    id: jalurTurnstile,
    filename: jalurTurnstile,
    loaded: true,
    exports: {
        getTurnstileConfig: async () => ({ secretKey: "" }),
        verifyTurnstile: async () => ({ ok: true }),
        isTurnstileRequired: async () => false
    }
};

// ── Pemuat controller ───────────────────────────────────────────────
const controller = require(path.join(__dirname, "..", "controllers", "resellerController.js"));

function buatRes() {
    const res = {
        _status: 200,
        _body: null,
        status(s) { res._status = s; return res; },
        json(b) { res._body = b; return res; }
    };
    return res;
}

function permintaan(ubah = {}) {
    return {
        body: {
            email: "baru@contoh.invalid",
            password: "rahasia123",
            fullname: "Pendaftar Uji",
            whatsapp: "628999000111",
            nik: "3277010308740025",
            ktp_url: "kyc/2026-10/berkas.bin",
            ...ubah
        },
        ip: "127.0.0.1",
        headers: {}
    };
}

function reset() {
    penggunaDenganEmail = [];
    penggunaDenganNomor = [];
    galatInsertUser = null;
    aplikasiDitulis = [];
    urutanPanggilan = [];
}

// ── Kerangka uji ────────────────────────────────────────────────────
let lulus = 0, gagal = 0;
function periksa(nama, syarat, keterangan) {
    if (syarat) { lulus++; console.log(`  LULUS  ${nama}`); }
    else { gagal++; console.log(`  GAGAL  ${nama}${keterangan ? " — " + keterangan : ""}`); }
}

(async () => {
    console.log("\n  ══ sim44: PENDAFTARAN RESELLER — NOMOR WHATSAPP BENTROK ══\n");

    // ── 1. Nomor sudah terpakai ─────────────────────────────────────
    reset();
    penggunaDenganNomor = [{ id: 27, email: "lama@contoh.invalid" }];
    let res = buatRes();
    await controller.resellerRegister(permintaan(), res);

    periksa("1. nomor bentrok -> 409", res._status === 409, `status=${res._status}`);
    periksa("2. kode PORTAL_PHONE_ALREADY_USED", res._body?.code === "PORTAL_PHONE_ALREADY_USED", `code=${res._body?.code}`);
    periksa("3. pesan menyebut NOMOR", /nomor/i.test(res._body?.message || ""), res._body?.message);
    periksa("4. pesan TIDAK menyebut email", !/email/i.test(res._body?.message || ""), res._body?.message);
    periksa("5. tidak ada akun yang dibuat", urutanPanggilan.filter((x) => x === "insert:users").length === 0, JSON.stringify(urutanPanggilan));

    // ── 2. Email sudah terpakai ─────────────────────────────────────
    reset();
    penggunaDenganEmail = [{ id: 5, email: "lama@contoh.invalid" }];
    res = buatRes();
    await controller.resellerRegister(permintaan(), res);

    periksa("6. email bentrok -> 409", res._status === 409, `status=${res._status}`);
    periksa("7. kode PORTAL_EMAIL_MUST_BE_SEPARATE", res._body?.code === "PORTAL_EMAIL_MUST_BE_SEPARATE", `code=${res._body?.code}`);
    periksa("8. pesan menyebut email", /email/i.test(res._body?.message || ""), res._body?.message);

    // ── 3. Email & nomor bebas -> harus lanjut ──────────────────────
    reset();
    res = buatRes();
    await controller.resellerRegister(permintaan(), res);

    periksa("9. email & nomor bebas -> TIDAK ditolak 409", res._status !== 409, `status=${res._status} code=${res._body?.code}`);
    periksa("10. nomor diperiksa SEBELUM insert", urutanPanggilan.indexOf("cek_nomor") < urutanPanggilan.indexOf("insert:users"),
        JSON.stringify(urutanPanggilan));
    periksa("11. pengajuan DITULIS ke reseller_applications (muncul di dashboard admin)",
        aplikasiDitulis.length > 0 && aplikasiDitulis.some((a) => a && a.nik),
        `tulisan=${aplikasiDitulis.length}`);

    // ── 4. Balapan: insert tetap gagal 23505 karena phone ───────────
    reset();
    galatInsertUser = {
        code: "23505",
        details: "Key (phone)=(628999000111) already exists.",
        message: 'duplicate key value violates unique constraint "users_phone_key"'
    };
    res = buatRes();
    await controller.resellerRegister(permintaan(), res);

    periksa("12. balapan phone -> 409", res._status === 409, `status=${res._status}`);
    periksa("13. balapan phone -> kode menyebut NOMOR", res._body?.code === "PORTAL_PHONE_ALREADY_USED", `code=${res._body?.code}`);
    periksa("14. balapan phone -> pesan TIDAK bohong soal email", !/email/i.test(res._body?.message || ""), res._body?.message);

    // ── 5. Balapan: insert gagal 23505 karena email ─────────────────
    reset();
    galatInsertUser = {
        code: "23505",
        details: "Key (email)=(baru@contoh.invalid) already exists.",
        message: 'duplicate key value violates unique constraint "users_email_key"'
    };
    res = buatRes();
    await controller.resellerRegister(permintaan(), res);

    periksa("15. balapan email -> 409 kode email", res._status === 409 && res._body?.code === "PORTAL_EMAIL_MUST_BE_SEPARATE",
        `status=${res._status} code=${res._body?.code}`);

    // ── 6. KTP tetap wajib ──────────────────────────────────────────
    reset();
    res = buatRes();
    await controller.resellerRegister(permintaan({ ktp_url: "" }), res);
    periksa("16. KTP wajib (400)", res._status === 400 && /ktp/i.test(res._body?.message || ""), `status=${res._status}`);

    // ── 7. NIK wajib 16 digit ───────────────────────────────────────
    reset();
    res = buatRes();
    await controller.resellerRegister(permintaan({ nik: "123" }), res);
    periksa("17. NIK minimal 16 digit (400)", res._status === 400 && /nik/i.test(res._body?.message || ""), `status=${res._status}`);

    // ── 8. Nomor WhatsApp tidak valid ───────────────────────────────
    reset();
    res = buatRes();
    await controller.resellerRegister(permintaan({ whatsapp: "abc" }), res);
    periksa("18. nomor tidak valid ditolak (400)", res._status === 400, `status=${res._status}`);

    // ── 9. Email tidak valid ────────────────────────────────────────
    reset();
    res = buatRes();
    await controller.resellerRegister(permintaan({ email: "bukan-email" }), res);
    periksa("19. email tidak valid ditolak (400)", res._status === 400, `status=${res._status}`);

    // ── 10. Password terlalu pendek ─────────────────────────────────
    reset();
    res = buatRes();
    await controller.resellerRegister(permintaan({ password: "123" }), res);
    periksa("20. password < 6 ditolak (400)", res._status === 400, `status=${res._status}`);

    console.log(`\n  ══ HASIL: ${lulus}/${lulus + gagal} lulus ══\n`);
    process.exit(gagal ? 1 : 0);
})().catch((e) => {
    console.error("\n  UJI GAGAL TOTAL:", e && e.message);
    console.error(e && e.stack ? e.stack.split("\n").slice(0, 6).join("\n") : "");
    process.exit(1);
});
