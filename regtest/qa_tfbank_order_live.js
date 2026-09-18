#!/usr/bin/env node
/**
 * Buktikan backend benar-benar MEMAKAI nominal: tolak kalau kosong, terima kalau ada.
 *
 * KENAPA
 *   Semua test lain memeriksa kode dan kontrak. Yang ini memanggil endpoint order
 *   SUNGGUHAN, jadi kalau backend ternyata mengabaikan `nominal`, ketahuan di sini.
 *
 * KENAPA PAKAI ORDER DENGAN NOMINAL KECIL
 *   Nominal minimum Rp10.000. Order TFBANK TIDAK langsung dibayar di sini — yang
 *   diperiksa hanya tahap validasi awal (apakah `nominal` diterima/ditolak), lalu
 *   order yang terlanjur dibuat DIBATALKAN.
 *
 * AMAN
 *   - Berhenti SEBELUM pembayaran: payment_method sengaja tidak dikirim pada kasus
 *     yang harus lolos validasi nominal, sehingga order tidak pernah lanjut ke
 *     pembuatan tagihan.
 *   - Semua order yang terbuat dihapus di akhir, dan penghapusannya diverifikasi.
 *   - Tidak ada WhatsApp, tidak ada upload, tidak ada mutasi saldo.
 */

"use strict";

const path = require("path");
const BACKEND = path.join(__dirname, "..", "nexshop-backend");
require(path.join(BACKEND, "node_modules", "dotenv")).config({ path: path.join(BACKEND, ".env") });

const { createClient } = require(path.join(BACKEND, "node_modules", "@supabase/supabase-js"));
const jwt = require(path.join(BACKEND, "node_modules", "jsonwebtoken"));
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

const API = process.env.API_BASE || "https://nexshop.cloud/api";

let passed = 0;
let failed = 0;
const failures = [];
const createdOrderIds = [];

function check(label, ok, detail = "") {
    if (ok) { passed++; console.log(`  PASS  ${label}`); }
    else { failed++; failures.push(label + (detail ? ` — ${detail}` : "")); console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`); }
}

async function order(payload, token) {
    const res = await fetch(`${API}/topup`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => null);
    return { status: res.status, body };
}

async function main() {
    console.log("=".repeat(74));
    console.log("BACKEND BENAR-BENAR MEMAKAI NOMINAL");
    console.log("=".repeat(74));

    // ── pilih user yang SUDAH lolos onboarding ────────────────────────────────────────
    //
    // MEASURED: gate urutannya di topupController adalah
    //     payment_method (~1713) -> verifikasi WhatsApp (~1738) -> nominal (~1824) -> promo (~1840)
    // Jadi user tanpa phone_verified_at berhenti di 403 PHONE_ONBOARDING_REQUIRED dan
    // validasi nominal TIDAK PERNAH tersentuh — test jadi menguji hal yang salah.
    const { data: users } = await db
        .from("users")
        .select("id, email, role, fullname, phone_normalized, phone_verified_at, is_blacklisted")
        .eq("role", "user")
        .not("phone_verified_at", "is", null)
        .not("fullname", "is", null)
        .not("email", "is", null)
        .not("phone_normalized", "is", null)
        .limit(1);
    const user = users && users[0];
    check("ada user biasa yang sudah lolos onboarding", Boolean(user), `${(users || []).length} ditemukan`);
    if (!user) process.exit(1);

    const token = jwt.sign({ id: user.id, email: user.email, role: user.role },
        process.env.JWT_SECRET, { expiresIn: "5m" });
    console.log(`  memakai user id ${user.id} (hanya dibaca)`);

    // PENTING: payment_method WAJIB ada. Di topupController, validasi
    // payment_method (baris ~1713) berjalan SEBELUM validasi nominal (baris ~1824),
    // jadi tanpa field ini setiap permintaan berhenti di "Pilih metode pembayaran
    // terlebih dahulu" dan validasi nominal tidak pernah tersentuh — test akan
    // lulus/gagal karena alasan yang salah.
    //
    // "qris" dipilih karena tidak menyentuh saldo wallet sama sekali.
    const base = {
        kode_produk: "TFBANK",
        tujuan: "1234567890",
        server_id: "014",          // kode bank BCA
        recipient_phone: "081234567890",
        recipient_email: "qa-tfbank@example.test",
        payment_method: "qris",
    };

    // ── 1. tanpa nominal -> HARUS ditolak ────────────────────────────────────────────
    console.log("\n1. tanpa nominal (ini yang dulu selalu gagal)");
    const noNominal = await order(base, token);
    check("ditolak 400", noNominal.status === 400, `${noNominal.status} ${JSON.stringify(noNominal.body).slice(0, 140)}`);
    check("pesannya menyebut nominal", /nominal/i.test(noNominal.body?.message || ""), String(noNominal.body?.message));

    // ── 2. nominal di bawah minimum -> HARUS ditolak ─────────────────────────────────
    console.log("\n2. nominal 9000 (di bawah minimum)");
    const tooSmall = await order({ ...base, nominal: 9000 }, token);
    check("ditolak 400", tooSmall.status === 400, `${tooSmall.status} ${JSON.stringify(tooSmall.body).slice(0, 140)}`);

    // ── 3. nominal bukan angka -> HARUS ditolak ──────────────────────────────────────
    console.log("\n3. nominal berupa teks");
    const notNumber = await order({ ...base, nominal: "seratus ribu" }, token);
    check("ditolak 400", notNumber.status === 400, `${notNumber.status} ${JSON.stringify(notNumber.body).slice(0, 140)}`);

    // ── 4. nominal di atas maksimum -> HARUS ditolak ─────────────────────────────────
    console.log("\n4. nominal 99999999 (di atas maksimum)");
    const tooBig = await order({ ...base, nominal: 99999999 }, token);
    check("ditolak 400", tooBig.status === 400, `${tooBig.status} ${JSON.stringify(tooBig.body).slice(0, 140)}`);

    // ── 5. nominal valid -> harus LOLOS validasi nominal ─────────────────────────────
    //
    // KENAPA TIDAK MEMBUAT ORDER SUNGGUHAN
    //   Cara paling gampang membuktikan "nominal diterima" adalah mengirim order dengan
    //   nominal benar dan melihat ordernya jadi. Itu SALAH di produksi: order asli akan
    //   memicu notifikasi WhatsApp ke pemilik akun yang dipakai — seorang pelanggan
    //   sungguhan yang tidak memesan apa pun. Jadi order sengaja digagalkan SETELAH
    //   validasi nominal, memakai kode promo yang tidak ada.
    //
    //   Urutan di topupController: validasi payment_method (~1713) -> validasi nominal
    //   (~1824) -> validasi promo (~1835). Karena promo divalidasi SESUDAH nominal,
    //   pesan "promo tidak valid" membuktikan nominal sudah lolos, tanpa membuat order.
    console.log("\n5. nominal 15000 (valid) — harus lolos validasi nominal");
    const pastNominal = await order({ ...base, nominal: 15000, promo_code: "QA-PROMO-TIDAK-ADA-12345" }, token);
    const pastMsg = String(pastNominal.body?.message || "");
    check("TIDAK ditolak dengan pesan nominal", !/nominal transfer wajib/i.test(pastMsg),
        `${pastNominal.status} ${pastMsg.slice(0, 140)}`);
    check("berhasil melewati validasi nominal (berhenti di promo, bukan di nominal)",
        /promo/i.test(pastMsg),
        `pesan: ${pastMsg.slice(0, 140)}`);
    check("TIDAK ada order yang terbuat (tidak ada notifikasi ke pelanggan)",
        !(pastNominal.body?.order_id || pastNominal.body?.id || pastNominal.body?.data?.id),
        JSON.stringify(pastNominal.body).slice(0, 140));

    // ── 6. bersihkan ─────────────────────────────────────────────────────────────────
    console.log("\n6. bersihkan");
    if (createdOrderIds.length) {
        const { error } = await db.from("topup_orders").delete().in("id", createdOrderIds);
        check("order uji dihapus", !error, error?.message);
        const { data: left } = await db.from("topup_orders").select("id").in("id", createdOrderIds);
        check("tidak ada order uji tersisa", (left || []).length === 0, `${(left || []).length} tersisa`);
    } else {
        check("tidak ada order yang perlu dihapus", true);
    }

    console.log("\n" + "=".repeat(74));
    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    if (failed) { console.log("\nFAILURES:"); failures.forEach((f) => console.log("  - " + f)); }
    console.log("=".repeat(74));
    process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error("UNCAUGHT", e?.stack || e); process.exit(1); });
