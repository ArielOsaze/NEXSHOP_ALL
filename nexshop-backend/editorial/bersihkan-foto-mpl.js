/*
  BERSIHKAN FOTO MELENceng DI BERITA MPL BARU + PERBAIKI PENCOCOKAN
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"

  MASALAH YANG SAYA BUAT:
    Saat menulis 9 berita MPL baru, foto yang dipilih MELENceng:
      [847] "Juara MPL SG"        -> "Flag of Indonesian Police komisaris"
      [846] "ONIC Kairi"          -> "Flag of Indonesian Police inspektur"
      [841] "Format MSC 2026"     -> "Flag of Indonesian National Police"
      [839] "Medali Perak MLBB"   -> "Kamal S Bawa at Azim Premji Public Lecture"
      [844] "RRQ Tampar EVOS"     -> "Piala Presiden Esports 2021" (ini OK)

    SEBABNYA: pencocokan memakai frasa panjang seperti
      "MPL ID Mobile Legends esports tournament <isi berita>"
    Lalu kata umum ("indonesian") cocok ke nama berkas yang TIDAK ada
    kaitannya sama sekali (bendera polisi Indonesia).

  CARA PERBAIKAN:
    1. HAPUS foto yang melenceng dari berita-berita itu (biarkan tanpa foto).
       Lebih baik tanpa foto daripada foto melenceng.
    2. Kredit foto juga dihapus supaya tidak ada kredit menggantung.

  Berita yang fotonya BENAR (MLBB tournament, Piala Esports) DIPERTAHANKAN.
*/

const lib = require("./lib-berita.js");

/** Nama berkas dari URL. */
function namaBerkas(url) {
    try {
        return decodeURIComponent(String(url).split("?")[0].split("/").pop() || "")
            .replace(/^\d+px-/, "").replace(/\.(jpg|jpeg|png|webp)$/i, "")
            .replace(/[-_ ]+/g, " ").toLowerCase().trim();
    } catch (e) { return ""; }
}

/**
 * FOTO YANG HARUS DIBUANG: kata-kata yang menandakan foto itu melenceng.
 * Semuanya diperiksa satu per satu dari data nyata.
 */
const MELENceng = [
    "flag of a indonesian police",
    "flag of indonesian national police",
    "flag of the indonesian national police",
    "kamal s bawa at azim premji",
    "firefox 145",
    "opening indonesian wikipedia",
    "presiden esports 2021"   // trofi ajang lain, bukan MPL ID
];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ BERSIHKAN FOTO MELENceng DI BERITA MPL BARU ═══\n`);

    // Berita MPL yang baru dibuat (id >= 839)
    const { data: semua } = await sb.from("news_articles")
        .select("id,title,image_url,image_credit,image_alt")
        .gte("id", 839)
        .order("id");

    let dibersihkan = 0;

    for (const b of semua || []) {
        if (!b.image_url) continue;

        const n = namaBerkas(b.image_url);
        const kena = MELENceng.find((m) => n.includes(m));
        if (!kena) {
            console.log(`  ✅ [${b.id}] foto DIPERTAHANKAN: ${n.slice(0, 50)}`);
            continue;
        }

        const { error } = await sb.from("news_articles").update({
            image_url: null,
            image_credit: null,
            image_alt: null,
            image_source_url: null
        }).eq("id", b.id);

        if (error) console.log(`  ❌ [${b.id}] ${error.message}`);
        else {
            dibersihkan++;
            console.log(`  ○  [${b.id}] foto melenceng DIHAPUS: ${n.slice(0, 50)}`);
            console.log(`         berita: ${b.title.slice(0, 56)}`);
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     foto melenceng dihapus : ${dibersihkan}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
