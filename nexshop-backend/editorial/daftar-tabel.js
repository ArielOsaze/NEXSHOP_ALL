/*
  DAFTAR TABEL & FUNGSI DI PROJECT SUPABASE NEXSHOP
  ═══════════════════════════════════════════════════════════════════════

  KENAPA
    Fitur langganan berita butuh tempat menyimpan email pelanggan. Sebelum
    memutuskan, perlu tahu tabel apa saja yang SUDAH ada (supaya tidak
    membuat tabel baru kalau bisa memakai yang ada) dan apakah ada fungsi
    RPC yang bisa menjalankan SQL.

  CARA KERJA
    PostgREST menyediakan dokumen OpenAPI di alamat dasar /rest/v1/.
    Dokumen itu memuat SEMUA tabel dan fungsi yang terlihat oleh kunci
    layanan. Skrip ini membacanya dan mencetak ringkasannya.

  PEMAKAIAN (dari server, karena kunci ada di .env server)
    node daftar-tabel.js
*/

const supabase = require("../config/db");

(async () => {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_KEY;

    const res = await fetch(url + "/rest/v1/", {
        headers: { apikey: key, Authorization: "Bearer " + key, Accept: "application/openapi+json" }
    });

    if (!res.ok) {
        console.log("  ❌ HTTP " + res.status + " — " + (await res.text()).slice(0, 200));
        return;
    }

    const spec = await res.json();
    const jalur = Object.keys(spec.paths || {});

    const tabel = [];
    const fungsi = [];
    for (const p of jalur) {
        const m = p.match(/^\/([a-zA-Z0-9_]+)$/);
        if (m) { tabel.push(m[1]); continue; }
        const f = p.match(/^\/rpc\/([a-zA-Z0-9_]+)$/);
        if (f) fungsi.push(f[1]);
    }

    console.log(`\n  ═══ TABEL (${tabel.length}) ═══\n`);
    tabel.sort().forEach((t) => console.log("    " + t));

    console.log(`\n  ═══ FUNGSI RPC (${fungsi.length}) ═══\n`);
    fungsi.sort().forEach((f) => console.log("    " + f));

    // Sorot yang berhubungan dengan berita/langganan/kontak
    const mencurigakan = tabel.filter((t) => /news|subscr|langgan|contact|email|mail|lead|audience/i.test(t));
    console.log(`\n  ═══ yang berhubungan berita/langganan/kontak (${mencurigakan.length}) ═══\n`);
    mencurigakan.forEach((t) => console.log("    " + t));
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
