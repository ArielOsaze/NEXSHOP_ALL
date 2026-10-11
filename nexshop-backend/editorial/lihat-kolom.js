/*
  LIHAT KOLOM TABEL YANG RELEVAN UNTUK FITUR LANGGANAN
  ═══════════════════════════════════════════════════════════════════════

  Membaca satu baris dari beberapa tabel, lalu mencetak nama kolomnya.
  Dipakai untuk memutuskan di mana data pelanggan berita disimpan
  TANPA membuat tabel baru (pembuatan tabel tidak bisa dilakukan dari sini).

  PEMAKAIAN
    node lihat-kolom.js
*/

const supabase = require("../config/db");

const TABEL = ["notification_events", "wa_marketing_contacts", "runtime_config", "wa_marketing_campaigns", "admin_notifications"];

(async () => {
    for (const nama of TABEL) {
        try {
            const { data, error } = await supabase.from(nama).select("*").limit(1);
            if (error) { console.log(`\n  ❌ ${nama}: ${error.message}`); continue; }
            const contoh = (data || [])[0];
            const kolom = contoh ? Object.keys(contoh) : [];
            console.log(`\n  ── ${nama} ──`);
            if (!kolom.length) { console.log("     (tabel kosong — kolom tidak terbaca dari data)"); continue; }
            console.log("     " + kolom.join(", "));
        } catch (e) {
            console.log(`\n  ❌ ${nama}: ${e.message}`);
        }
    }
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
