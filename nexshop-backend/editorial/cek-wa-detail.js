/*
  DETAIL KESEHATAN WA — SESI & NOTIFIKASI TERAKHIR
  ═══════════════════════════════════════════════════════════════════════

  Memeriksa:
    1. Jenis notifikasi apa yang sukses terakhir kali (notification_events)
    2. Status sesi gateway secara rinci (endpoint /health lengkap)
    3. Pesan outbound terakhir dari wa_marketing_messages

  PEMAKAIAN
    node cek-wa-detail.js
*/

const supabase = require("../config/db");
const { getWaApiConfig } = require("../config/settings");

(async () => {
    console.log("\n  ═══ NOTIFIKASI TERAKHIR (jenis & status) ═══\n");
    const { data: ev } = await supabase
        .from("notification_events")
        .select("notification_type, status, sent_at")
        .order("sent_at", { ascending: false, nullsFirst: false })
        .limit(6);
    (ev || []).forEach((n) => console.log(`    ${String(n.sent_at || "-").slice(0, 19)}  ${n.notification_type}  ${n.status}`));

    console.log("\n  ═══ PESAN WA OUTBOUND TERAKHIR ═══\n");
    const { data: msg, error: e2 } = await supabase
        .from("wa_marketing_messages")
        .select("direction, status, created_at, body")
        .eq("direction", "outbound")
        .order("created_at", { ascending: false })
        .limit(5);
    if (e2) console.log("    ❌ " + e2.message);
    else if (!msg || !msg.length) console.log("    (belum ada pesan outbound)");
    else msg.forEach((m) => console.log(`    ${String(m.created_at).slice(0, 19)}  ${m.status}  ${String(m.body || "").slice(0, 40)}`));

    // Sesi gateway
    console.log("\n  ═══ SESI GATEWAY ═══\n");
    try {
        const { url } = await getWaApiConfig({ fresh: true });
        const base = url.replace(/:\d+$/, ":8081");
        const res = await fetch(base + "/health");
        const j = await res.json();
        const s = j.sessions || {};
        console.log(`    total=${s.total} connected=${s.connected} notConnected=${s.notConnected} failed=${s.failed} disconnected=${s.disconnected}`);
        if (Array.isArray(j.sessionList)) {
            j.sessionList.slice(0, 5).forEach((x) => console.log(`      - ${JSON.stringify(x).slice(0, 120)}`));
        }
        // Coba endpoint daftar sesi kalau ada
        for (const jalur of ["/sessions", "/api/sessions", "/status"]) {
            try {
                const r2 = await fetch(base + jalur);
                const t = await r2.text();
                if (r2.ok && t.length < 400) { console.log(`    ${jalur}: ${t.slice(0, 200)}`); }
            } catch (_) {}
        }
    } catch (e) {
        console.log("    ❌ " + e.message);
    }
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
