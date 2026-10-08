/*
  TAMBAHKAN BERITA XINET YANG BELUM ADA
  ═══════════════════════════════════════════════════════════════════════

  KENAPA hanya 1 berita Xinet yang masuk:
  Ketiga berita Xinet punya URL sumber yang sama (https://xinet.id/),
  sedangkan pengumpul berita membuang duplikat berdasarkan URL. Jadi dua
  berita Xinet dibuang meski judulnya berbeda.

  Perbaikannya: yang dibuang seharusnya duplikat berdasarkan JUDUL, bukan
  URL -- dua berita berbeda boleh punya sumber yang sama. (Itu sudah
  diperbaiki di reset-isi-berita.js.)

  Skrip ini menyisipkan berita Xinet yang belum ada, tanpa menyentuh yang
  sudah ada.
*/

const lib = require("./lib-berita.js");

function jadikanParagraf(fakta) {
    return fakta.map((f) => "<p>" + f + "</p>").join("\n");
}

(async () => {
    const sb = lib.db();
    console.log("\n  ═══ TAMBAHKAN BERITA XINET YANG BELUM ADA ═══\n");

    let ditambah = 0;
    for (const x of lib.XINET) {
        const slug = lib.slugDari(x.judul);
        const konten = jadikanParagraf(x.fakta);
        const jumlahKata = konten.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;

        const { data: ada } = await sb.from("news_articles").select("id").eq("slug", slug).maybeSingle();
        if (ada) {
            console.log(`    ⏭  sudah ada: ${x.judul.slice(0, 52)}`);
            continue;
        }

        const foto = await lib.cariFoto(lib.kataKunciFoto(x.judul, x.kategori));
        const sekarang = new Date().toISOString();

        const baris = {
            slug,
            title: x.judul,
            excerpt: x.ringkas.slice(0, 240),
            content: konten,
            category: x.kategori,
            tags: [x.kategori, "NexShop", "Xinet"],
            author: x.sumberNama,
            status: "published",
            published_at: sekarang,
            created_at: sekarang,
            updated_at: sekarang,
            image_url: foto ? foto.url : null,
            image_credit: foto ? `${foto.kredit} · ${foto.lisensi} · Wikimedia Commons` : null,
            seo_title: x.judul.slice(0, 70),
            seo_description: x.ringkas.slice(0, 160),
            keywords: [x.kategori, "Xinet", "NexShop", "teknologi"],
            view_count: 0,
            is_featured: false,
            is_pinned: false,
            word_count: jumlahKata
        };

        const { data: masuk, error } = await sb.from("news_articles").insert(baris).select("id").single();
        if (error) {
            console.log(`    ❌ ${x.judul.slice(0, 50)}: ${error.message.slice(0, 50)}`);
            continue;
        }

        // Kredit sumber: nama + URL resminya
        await sb.from("news_sources").insert({
            article_id: masuk.id,
            source_name: x.sumberNama,
            source_url: x.sumberUrl,
            source_title: x.judul,
            source_published_at: sekarang,
            notes: foto ? `Foto: ${foto.kredit} (${foto.lisensi}) — ${foto.halaman}` : null
        });

        ditambah++;
        console.log(`    ✅ ${konten.length} kar · ${x.fakta.length} paragraf · ${jumlahKata} kata · foto ${foto ? "✓" : "✗"}`);
        console.log(`       ${x.judul}`);
        await new Promise((r) => setTimeout(r, 1500));
    }

    // Hasil akhir
    const { data: x1 } = await sb.from("news_articles").select("slug, title, content, image_url, image_credit").ilike("title", "%xinet%");
    const { count } = await sb.from("news_articles").select("*", { count: "exact", head: true });

    console.log(`\n  ═══ BERITA XINET DI DATABASE ═══`);
    for (const b of x1 || []) {
        console.log(`    • ${b.title.slice(0, 56)}`);
        console.log(`      isi: ${String(b.content || "").length} kar · foto: ${b.image_url ? "ADA" : "TIDAK"} · kredit: ${b.image_credit ? "ADA" : "TIDAK"}`);
    }
    console.log(`\n    ditambahkan  : ${ditambah}`);
    console.log(`    TOTAL berita : ${count}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
