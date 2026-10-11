/*
  BACA SKEMA SEBENARNYA DARI OPENAPI POSTGREST
  ═══════════════════════════════════════════════════════════════════════

  Migrasi SQL di repo bisa berbeda dengan tabel yang benar-benar ada di
  Supabase (migrasi dijalankan manual di SQL Editor, kadang disesuaikan).
  Dokumen OpenAPI di /rest/v1/ memuat definisi kolom yang SEBENARNYA.

  PEMAKAIAN
    node lihat-skema.js wa_marketing_contacts
    node lihat-skema.js wa_marketing_contacts news_articles
*/

const supabase = require("../config/db");

(async () => {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_KEY;

    const res = await fetch(url + "/rest/v1/", {
        headers: { apikey: key, Authorization: "Bearer " + key, Accept: "application/openapi+json" }
    });
    if (!res.ok) { console.log("  ❌ HTTP " + res.status); return; }
    const spec = await res.json();

    const minta = process.argv.slice(2);
    const daftar = minta.length ? minta : ["wa_marketing_contacts"];

    for (const nama of daftar) {
        const def = (spec.definitions || {})[nama];
        console.log(`\n  ── ${nama} ──`);
        if (!def) { console.log("     (tidak ditemukan di dokumen)"); continue; }
        const kolom = Object.entries(def.properties || {});
        for (const [k, v] of kolom) {
            const tipe = v.format || v.type || "?";
            const wajib = (def.required || []).includes(k) ? " [WAJIB]" : "";
            const bawaan = v.default !== undefined ? " default=" + JSON.stringify(v.default) : "";
            console.log(`     ${k.padEnd(22)} ${tipe}${wajib}${bawaan}`);
        }
    }
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
