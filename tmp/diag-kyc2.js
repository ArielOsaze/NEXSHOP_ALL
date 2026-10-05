/**
 * Fokus: pengajuan TERBARU + user yang statusnya masih 'none'.
 * Mencari tahu apakah pendaftaran terakhir benar-benar membuat baris
 * pengajuan, atau gagal di tengah jalan.
 */
"use strict";

const supabase = require("./config/db");

(async () => {
    // ── 5 pengajuan terbaru ──────────────────────────────────────────
    const { data: app } = await supabase
        .from("reseller_applications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(5);

    console.log("  ── 5 PENGAJUAN TERBARU ──");
    (app || []).forEach((a) => {
        console.log(`\n  user=${a.user_id} | ${a.created_at}`);
        console.log(`    status=${a.status} | nama=${a.fullname || "-"}`);
        console.log(`    wajah: skor=${a.face_match_score ?? "NULL"} liveness=${a.face_liveness_passed ?? "NULL"}`);
        console.log(`    selfie=${a.selfie_url ? String(a.selfie_url).slice(0, 60) : "NULL"}`);
        console.log(`    ktp=${a.ktp_url ? String(a.ktp_url).slice(0, 60) : "NULL"}`);
        console.log(`    kolom tersedia: ${Object.keys(a).join(",").slice(0, 300)}`);
    });

    // ── User 41 & 42: apakah punya pengajuan? ────────────────────────
    for (const uid of [41, 42, 43]) {
        const { data: u } = await supabase
            .from("users")
            .select("id, email, reseller_status, created_at")
            .eq("id", uid)
            .maybeSingle();
        const { data: a } = await supabase
            .from("reseller_applications")
            .select("id, status, created_at, fullname")
            .eq("user_id", uid);
        const { data: pa } = await supabase
            .from("reseller_portal_accounts")
            .select("id, status, created_at")
            .eq("user_id", uid);

        console.log(`\n  ── USER ${uid} ──`);
        console.log(`    ${u ? u.email + " | reseller_status=" + u.reseller_status : "TIDAK ADA"}`);
        console.log(`    pengajuan: ${(a || []).length ? JSON.stringify(a) : "TIDAK ADA"}`);
        console.log(`    akun portal: ${(pa || []).length ? JSON.stringify(pa) : "TIDAK ADA"}`);
    }

    // ── Berapa pengajuan yang PUNYA data wajah? ──────────────────────
    const { data: semua } = await supabase
        .from("reseller_applications")
        .select("user_id, status, face_match_score, face_liveness_passed, selfie_url");
    const adaWajah = (semua || []).filter((a) => a.face_match_score != null || a.selfie_url);
    console.log(`\n  ── DATA WAJAH ──`);
    console.log(`    total pengajuan       : ${(semua || []).length}`);
    console.log(`    punya data wajah      : ${adaWajah.length}`);
    (adaWajah || []).forEach((a) => {
        console.log(`      user=${a.user_id} skor=${a.face_match_score} selfie=${a.selfie_url ? "ADA" : "-"}`);
    });
})();
