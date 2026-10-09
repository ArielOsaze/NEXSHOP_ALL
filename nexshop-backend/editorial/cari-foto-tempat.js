/*
  CARI FOTO YANG COCOK KARENA NAMA TEMPAT
  ═══════════════════════════════════════════════════════════════════════

  MASALAH YANG SUDAH TERBUKTI:
    berita "Marc Marquez" -> foto "Post Office, Marquez, TX"  (nama kota!)
    berita "Feri Amsari"  -> foto "Temple, Aamsari"           (nama mirip)
    berita "Jalan Teknologi" -> dianggap teknologi

  Pola ini masih mungkin ada di berita lain. Skrip ini mencari foto yang
  nama berkasnya memuat PENANDA TEMPAT (nama negara bagian, kota, jalan,
  gedung) -- tanda bahwa kata kuncinya cocok secara kebetulan saja.
*/

const lib = require("./lib-berita.js");

// Penanda bahwa nama berkas menunjuk TEMPAT, bukan pokok berita
const PENANDA_TEMPAT = [
    "alabama", "texas", "california", "florida", "york", "london", "paris",
    "tokyo", "beijing", "sydney", "melbourne", "ontario", "quebec",
    "damansara", "selangor", "johor", "sabah", "sarawak",
    "temple", "church", "cathedral", "mosque", "shrine",
    "post office", "city hall", "town hall", "courthouse",
    "county", "borough", "township", "village", "hamlet",
    "street", "road", "avenue", "boulevard", "lane", "highway",
    "bridge", "tunnel", "station", "airport terminal",
    "university", "college", "school district",
    "museum", "library", "park ", "garden", "cemetery",
    "river", "lake", "mountain", "island", "beach", "forest"
];

// Kata yang menandakan berita tentang TEKNOLOGI/GAME -- kalau fotonya
// tempat, hampir pasti salah.
const TOPIK_TEKNOLOGI = [
    "teknologi", "digital", "aplikasi", "game", "gaming", "ai", "artificial",
    "internet", "komputer", "laptop", "ponsel", "smartphone", "data",
    "server", "cloud", "aplikasi", "software", "startup", "esports",
    "mobile legends", "mpl", "chip", "robot", "kripto", "fintech"
];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ CARI FOTO COCOK KARENA NAMA TEMPAT ═══\n`);

    const { data } = await sb.from("news_articles")
        .select("id,title,image_url,content")
        .order("id");

    const mencurigakan = [];

    for (const b of data || []) {
        if (!b.image_url) continue;

        const nama = decodeURIComponent(String(b.image_url).split("?")[0].split("/").pop() || "")
            .toLowerCase().replace(/[-_%]/g, " ");

        const adaTempat = PENANDA_TEMPAT.some((p) => nama.includes(p));
        if (!adaTempat) continue;

        // Berita tentang teknologi/game tapi fotonya tempat -> hampir pasti salah
        const judulIsi = (b.title + " " + String(b.content || "").slice(0, 400)).toLowerCase();
        const tentangTeknologi = TOPIK_TEKNOLOGI.some((t) => judulIsi.includes(t));

        if (tentangTeknologi) {
            mencurigakan.push({ ...b, namaFoto: nama, alasan: "berita teknologi/game tapi foto tempat" });
        }
    }

    console.log(`  ditemukan: ${mencurigakan.length}\n`);

    if (mencurigakan.length === 0) {
        console.log("  ✅ tidak ada foto yang cocok karena nama tempat\n");
        return;
    }

    console.log(`  ═══ DAFTAR ═══\n`);
    mencurigakan.forEach((b) => {
        console.log(`  [${b.id}] ${b.title.slice(0, 56)}`);
        console.log(`      foto: ${decodeURIComponent(String(b.image_url).split("/").pop()).slice(0, 62)}`);
    });
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
