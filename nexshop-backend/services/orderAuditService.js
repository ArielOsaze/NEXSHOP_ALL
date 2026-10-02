"use strict";

const supabase = require("../config/db");
const { computeEntryHash, GENESIS_HASH } = require("../utils/orderTestAudit");

// ===========================================================
// PENULIS JEJAK AUDIT TEST ORDER
//
// Setiap penulisan membaca baris terakhir lebih dulu untuk mendapatkan
// `prev_hash`, lalu meng-insert baris baru yang mengikat dirinya ke
// baris itu. Karena semua aksi test order dipicu manusia satu per satu
// (bukan job paralel), pola baca-lalu-tulis ini cukup; kalau suatu saat
// test order dibuat otomatis dalam jumlah besar, ganti dengan RPC
// atomik seperti pola walletService.
//
// Kegagalan menulis audit TIDAK pernah menggagalkan operasi utama
// (sama seperti logSensitiveAction di adminPinMiddleware), tetapi
// selalu tercetak di log server supaya tetap kelihatan operator.
// ===========================================================

const MAX_DETAIL_LENGTH = 4000;

function safeDetail(detail) {
    if (!detail || typeof detail !== "object") return {};
    try {
        const json = JSON.stringify(detail);
        if (json == null) return {};
        if (json.length <= MAX_DETAIL_LENGTH) return JSON.parse(json);
        return { truncated: true, preview: json.slice(0, MAX_DETAIL_LENGTH) };
    } catch (_) {
        // detail mengandung circular reference / BigInt: jangan sampai
        // kegagalan serialisasi menutup jalur audit.
        return { unserializable: true };
    }
}

async function recordTestOrderAudit({ orderId, action, actorUserId, actorEmail, detail }) {
    const occurredAt = new Date().toISOString();
    let prevHash = GENESIS_HASH;

    try {
        const { data: lastRow, error: lastError } = await supabase
            .from("order_test_audit_logs")
            .select("entry_hash")
            .eq("order_id", String(orderId))
            .order("id", { ascending: false })
            .limit(1)
            .maybeSingle();

        if (lastError) throw lastError;
        if (lastRow?.entry_hash) prevHash = lastRow.entry_hash;

        const entry = {
            order_id: String(orderId),
            action: String(action),
            actor_user_id: actorUserId == null ? null : actorUserId,
            actor_email: String(actorEmail || ""),
            occurred_at: occurredAt,
            detail: safeDetail(detail),
            prev_hash: prevHash
        };

        const entryHash = computeEntryHash(entry);
        const { error } = await supabase.from("order_test_audit_logs").insert([
            { ...entry, entry_hash: entryHash }
        ]);
        if (error) throw error;

        return { ok: true, entry_hash: entryHash };
    } catch (err) {
        // Tabel belum ada (migration 035 belum dijalankan) atau database
        // sedang bermasalah: catat di log server, jangan jatuhkan aksi.
        console.error(`orderTestAudit gagal (${action} ${orderId}):`, err.message || err);
        return { ok: false, error: err.message || String(err) };
    }
}

async function readTestOrderAudit(orderId) {
    const { data, error } = await supabase
        .from("order_test_audit_logs")
        .select("*")
        .eq("order_id", String(orderId))
        .order("id", { ascending: true });

    if (error) throw error;
    return data || [];
}

// Dipakai endpoint superadmin untuk membuktikan rantai tidak diubah.
async function readRecentTestAudit(limit = 200) {
    const { data, error } = await supabase
        .from("order_test_audit_logs")
        .select("*")
        .order("id", { ascending: false })
        .limit(Math.min(Math.max(Number(limit) || 200, 1), 500));

    if (error) throw error;
    return (data || []).reverse();
}

module.exports = { recordTestOrderAudit, readTestOrderAudit, readRecentTestAudit };
