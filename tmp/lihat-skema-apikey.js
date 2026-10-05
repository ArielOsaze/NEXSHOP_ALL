/**
 * Lihat skema reseller_api_keys supaya uji end-to-end bisa membuat kunci
 * sementara dengan nama kolom yang benar.
 */
"use strict";

const supabase = require("./config/db");

(async () => {
    const { data, error } = await supabase
        .from("reseller_api_keys")
        .select("*")
        .limit(1);

    if (error) {
        console.log("  GAGAL baca:", error.message);
        return;
    }
    if (!data || !data.length) {
        console.log("  tabel kosong — mencoba menebak dari kunci yang ada:");
        // Coba insert dengan kolom minimal untuk melihat error kolom mana
        const { error: e2 } = await supabase
            .from("reseller_api_keys")
            .insert([{ user_id: 42 }])
            .select();
        console.log("  insert minimal:", e2 ? e2.message.slice(0, 200) : "berhasil (dihapus)");
        return;
    }
    console.log("  kolom yang ada:", Object.keys(data[0]).join(", "));

    const { data: rows } = await supabase
        .from("reseller_api_keys")
        .select("id, user_id, status, is_active, label")
        .limit(5);
    console.log("  contoh baris:", JSON.stringify(rows, null, 0).slice(0, 400));
})();
