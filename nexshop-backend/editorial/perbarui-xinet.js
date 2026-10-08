/*
  PERBARUI BERITA XINET YANG SUDAH TERSIMPAN
  ═══════════════════════════════════════════════════════════════════════

  Berita Xinet versi pertama hanya 653 karakter (2 paragraf). Pemilik toko
  minta "isi berita yg banyak layaknya berita", jadi faktanya ditambah dari
  5 menjadi 10-12 butir per berita, dan isinya ditulis ulang jadi paragraf
  yang mengalir.

  Skrip ini mengganti isi ketiga berita Xinet yang sudah ada di database.
  Judul dan slug TIDAK diubah supaya tautan yang sudah ada tetap hidup.
*/

const path = require("path");
const lib = require("./lib-berita.js");

/** Susun paragraf yang mengalir dari daftar fakta */
function jadikanParagraf(fakta) {
    return fakta.map((f) => "<p>" + f + "</p>").join("\n");
}

(async () => {
    const sb = lib.db();

    console.log("\n  ═══ PERBARUI BERITA XINET ═══\n");

    let berhasil = 0;
    for (const x of lib.XINET) {
        const slug = lib.slugDari(x.judul);
        const konten = jadikanParagraf(x.fakta);
        const jumlahKata = konten.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;

        const { data: ada } = await sb.from("news_articles").select("id, title, content").eq("slug", slug).maybeSingle();
        if (!ada) {
            console.log(`    ⏭  tidak ada di database: ${x.judul.slice(0, 52)}`);
            continue;
        }

        const panjangLama = String(ada.content || "").length;
        const { error } = await sb.from("news_articles").update({
            content: konten,
            excerpt: x.ringkas.slice(0, 240),
            word_count: jumlahKata,
            seo_description: x.ringkas.slice(0, 160),
            updated_at: new Date().toISOString()
        }).eq("id", ada.id);

        if (error) {
            console.log(`    ❌ ${x.judul.slice(0, 50)}: ${error.message.slice(0, 45)}`);
        } else {
            berhasil++;
            console.log(`    ✅ ${String(panjangLama).padStart(4)} → ${String(konten.length).padStart(4)} kar · ${x.fakta.length} paragraf · ${jumlahKata} kata`);
            console.log(`       ${x.judul.slice(0, 64)}`);
        }
    }

    // Tampilkan hasil akhir
    const { data: xinet } = await sb.from("news_articles")
        .select("slug, title, content, image_url, image_credit")
        .ilike("slug", "xinet%");
    const { data: x2 } = await sb.from("news_articles")
        .select("slug, title, content, image_url, image_credit")
        .ilike("title", "%xinet%");

    const semuaXinet = [...(xinet || []), ...(x2 || [])].filter(
        (v, i, a) => a.findIndex((t) => t.slug === v.slug) === i
    );

    console.log(`\n  ═══ HASIL BERITA XINET ═══`);
    for (const b of semuaXinet) {
        console.log(`    • ${b.title.slice(0, 58)}`);
        console.log(`      isi: ${String(b.content || "").length} kar · foto: ${b.image_url ? "ADA" : "TIDAK ADA"} · kredit: ${b.image_credit ? "ADA" : "TIDAK ADA"}`);
    }

    const { count } = await sb.from("news_articles").select("*", { count: "exact", head: true });
    console.log(`\n    TOTAL berita di database: ${count}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
