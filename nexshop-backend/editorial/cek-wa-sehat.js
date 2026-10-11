/*
  PERIKSA KESEHATAN PENGIRIMAN WHATSAPP
  ═══════════════════════════════════════════════════════════════════════

  KENAPA
    Fitur langganan berita akan mengirim notifikasi lewat WhatsApp. Sebelum
    membangun di atasnya, perlu dipastikan gateway WA benar-benar bisa
    mengirim. Health endpoint gateway melaporkan 0 sesi terhubung, jadi
    perlu dilihat: apakah pengiriman terakhir sukses atau gagal?

  CARA KERJA
    Membaca log pengiriman terakhir dari tabel wa_marketing_messages
    (arah outbound) dan tabel notification_events, lalu mencetak statusnya.

  PEMAKAIAN
    node cek-wa-sehat.js
*/

const supabase = require("../config/db");

(async () => {
    console.log("\n  ═══ LOG PESAN WA (outbound) ═══\n");
    const { data: pesan, error: e1 } = await supabase
        .from("wa_marketing_messages")
        .select("direction, status, created_at, last_error")
        .order("created_at", { ascending: false })
        .limit(8);
    if (e1) console.log("    ❌ " + e1.message);
    else if (!pesan || !pesan.length) console.log("    (belum ada catatan pesan)");
    else pesan.forEach((m) => console.log(`    ${String(m.created_at).slice(0, 19)}  ${m.direction}  ${m.status}`));

    console.log("\n  ═══ NOTIFIKASI ORDER (notification_events) ═══\n");
    const { data: ev, error: e2 } = await supabase
        .from("notification_events")
        .select("notification_type, status, sent_at, last_error, attempt_count")
        .order("sent_at", { ascending: false, nullsFirst: false })
        .limit(8);
    if (e2) console.log("    ❌ " + e2.message);
    else if (!ev || !ev.length) console.log("    (belum ada catatan notifikasi)");
    else ev.forEach((n) => console.log(`    ${String(n.sent_at || "-").slice(0, 19)}  ${n.notification_type}  ${n.status}  (coba ${n.attempt_count})${n.last_error ? "  err: " + String(n.last_error).slice(0, 40) : ""}`));

    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
