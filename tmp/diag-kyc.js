/**
 * Diagnosa: kenapa pendaftaran reseller + KYC tidak masuk ke dashboard?
 *
 * Yang diperiksa:
 *   1. Pengajuan terbaru di reseller_applications (siapa, kapan, status)
 *   2. Apakah data wajah & KYC ikut tersimpan
 *   3. Akun portal reseller yang terbuat
 *   4. Apakah user-nya punya reseller_status yang benar
 *
 * HANYA MEMBACA — tidak mengubah apa pun.
 */
"use strict";

const supabase = require("./config/db");

(async () => {
    // ── 1. Pengajuan terbaru ─────────────────────────────────────────
    const { data: app, error: e1 } = await supabase
        .from("reseller_applications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(8);

    if (e1) {
        console.log("  GAGAL baca reseller_applications:", e1.message.slice(0, 120));
    } else {
        console.log(`  ── PENGAJUAN TERBARU (${(app || []).length}) ──`);
        (app || []).forEach((a) => {
            console.log(`\n  id=${a.id} | user=${a.user_id}`);
            console.log(`    dibuat  : ${a.created_at}`);
            console.log(`    status  : ${a.status}`);
            console.log(`    nama    : ${a.fullname || "-"} | WA: ${a.phone || a.whatsapp || "-"}`);
            console.log(`    NIK     : ${a.nik ? String(a.nik).slice(0, 6) + "******" : "-"}`);
            console.log(`    wajah   : skor=${a.face_match_score ?? "-"} liveness=${a.face_liveness_passed ?? "-"} selfie=${a.selfie_url ? "ADA" : "-"}`);
            console.log(`    KTP     : ${a.ktp_url ? "ADA" : "-"}`);
        });
    }

    // ── 2. Akun portal reseller ──────────────────────────────────────
    const { data: portal, error: e2 } = await supabase
        .from("reseller_portal_accounts")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(8);

    if (e2) {
        console.log("\n  GAGAL baca reseller_portal_accounts:", e2.message.slice(0, 120));
    } else {
        console.log(`\n  ── AKUN PORTAL TERBARU (${(portal || []).length}) ──`);
        (portal || []).forEach((a) => {
            console.log(`    id=${a.id} user=${a.user_id} status=${a.status} dibuat=${a.created_at}`);
        });
    }

    // ── 3. User dengan status reseller ──────────────────────────────
    const { data: users } = await supabase
        .from("users")
        .select("id, email, reseller_status, reseller_tier, created_at")
        .order("created_at", { ascending: false })
        .limit(10);
    console.log("\n  ── USER TERBARU ──");
    (users || []).forEach((u) => {
        console.log(`    id=${u.id} ${u.email} status=${u.reseller_status} tier=${u.reseller_tier || "-"} (${u.created_at})`);
    });

    // ── 4. Ringkasan status pengajuan ───────────────────────────────
    const { data: semua } = await supabase
        .from("reseller_applications")
        .select("status");
    const per = {};
    (semua || []).forEach((a) => { per[a.status] = (per[a.status] || 0) + 1; });
    console.log("\n  ── RINGKASAN STATUS PENGAJUAN ──");
    console.log("   ", JSON.stringify(per));
})();
