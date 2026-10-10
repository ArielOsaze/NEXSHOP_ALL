/*
  BERSIHKAN SISA FOTO MELENceng DI BERITA MPL BARU (LANJUTAN)
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"

  TEMUAN LANJUTAN (setelah pembersihan pertama, 5 foto dihapus):

    MASIH MELENceng:
      [849] "Esports Berpeluang Sumbang Emas, ML Indonesia Lolos Final"
            foto: "Peningkatan pariwisata bahari Maluku"     ❌
      [850] "ASPIMTEL Dorong Ekonomi Digital Lewat Turnamen ML"
            foto: "Wamenparekraf Dorong Generasi Muda Aktif"  ❌
      [851] "BRI Junio Gandeng Mobile Legends: Bang Bang"
            foto: "Veinte de Junio Railway Station"          ❌
            ("Junio" cocok ke nama stasiun kereta Argentina!)
      [852] "Mobile Legends Indonesia raih medali perak"
            foto: "Legends of Chattisgarh"                   ❌
            ("Legends" cocok ke nama tempat di India)
      [853] "Jadwal Asian Games: Esports MLBB dan panjat tebing"
            foto: "Asian Games Doha 2006 fireworks"          ❌
            (kembang api upacara, bukan esports)

    BENAR (dipertahankan):
      [840] "Player To Watch: Arfy, Mesin Savage Alter Ego"
            foto: "MLBB tournament at SM MOA Music Hall"     ✅
      [848] "Mobile Legends Indonesia Raih Perak Asian Games 2026"
            foto: "2026 Esports World Cup Mobile Legends"    ✅

  CARA: hapus foto (image_url + kredit + alt) dari 5 berita melenceng itu.
*/

const lib = require("./lib-berita.js");

/** ID berita yang fotonya melenceng -- dari pemeriksaan satu per satu. */
const HAPUS = [849, 850, 851, 852, 853];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ HAPUS SISA FOTO MELENceng ═══\n`);

    let dihapus = 0;

    for (const id of HAPUS) {
        const { data: b } = await sb.from("news_articles")
            .select("id,title,image_url").eq("id", id).single();

        if (!b) { console.log(`  ⚠️  [${id}] tidak ada`); continue; }

        let n = "(tanpa foto)";
        try {
            n = decodeURIComponent(String(b.image_url || "").split("?")[0].split("/").pop() || "").slice(0, 50);
        } catch (e) {}

        const { error } = await sb.from("news_articles").update({
            image_url: null,
            image_credit: null,
            image_alt: null,
            image_source_url: null
        }).eq("id", id);

        if (error) console.log(`  ❌ [${id}] ${error.message}`);
        else {
            dihapus++;
            console.log(`  ○  [${id}] foto dihapus: ${n}`);
            console.log(`         berita: ${b.title.slice(0, 56)}`);
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     foto melenceng dihapus : ${dihapus}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
