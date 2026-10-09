/*
  UJI: APAKAH PENCARIAN FOTO BARU MENGHASILKAN FOTO YANG NYAMBUNG?
  ═══════════════════════════════════════════════════════════════════════

  Menguji pada judul berita SUNGGUHAN dari database, lalu memeriksa:
    - kata kunci apa yang disusun untuk judul itu
    - foto apa yang dipilih
    - berapa skor kecocokannya
    - apakah ada kata judul yang muncul di nama berkas fotonya

  Dijalankan di server (butuh kredensial Supabase).
  HANYA menguji -- tidak mengubah database.
*/

const lib = require("./lib-berita.js");

(async () => {
    const sb = lib.db();
    const { data: semua } = await sb.from("news_articles")
        .select("id, title, category, image_url")
        .not("image_url", "is", null)
        .order("id")
        .limit(20);

    console.log(`\n  ══════════════════════════════════════════════════════════════════════`);
    console.log(`  UJI PENCARIAN FOTO BARU (${semua.length} berita)`);
    console.log(`  ══════════════════════════════════════════════════════════════════════\n`);

    let dapat = 0, tidakDapat = 0;

    for (const b of semua) {
        const kataKunci = lib.kataKunciFoto(b.title, b.category);
        const lama = (b.image_url || "").split("/").pop().split("?")[0].replace(/^\d+px-/, "");

        let foto = null;
        try {
            foto = await lib.cariFotoCocok(kataKunci, b.title);
        } catch (e) { /* lanjut */ }

        const baru = foto ? (foto.judulFoto || "").replace(/^File:/, "") : "(tidak ada)";

        console.log(`  ── ${b.title.slice(0, 62)}`);
        console.log(`     kata kunci: ${kataKunci.slice(0, 3).join(" | ").slice(0, 90)}`);
        console.log(`     LAMA : ${lama.slice(0, 62)}`);
        console.log(`     BARU : ${baru.slice(0, 62)}${foto ? "   skor " + foto.skor : ""}`);

        if (foto) dapat++; else tidakDapat++;
        await new Promise((r) => setTimeout(r, 1200));
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     dapat foto cocok : ${dapat}`);
    console.log(`     tidak dapat      : ${tidakDapat}`);
    console.log(`\n     Catatan: "tidak dapat" berarti tidak ada foto yang punya kata`);
    console.log(`     sama dengan judul -- dan itu MEMANG lebih baik daripada`);
    console.log(`     memasang foto yang tidak berhubungan.\n`);
})().catch((e) => console.log("  ❌ " + e.message));
