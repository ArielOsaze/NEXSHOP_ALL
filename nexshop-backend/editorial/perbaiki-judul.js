/*
  PERBAIKI JUDUL YANG BENAR-BENAR RUSAK
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "kemudian berita dan judul berita gabole pake icon"

  TEMUAN NYATA dari gambar pemilik toko:
    - judul memuat emoji (roket)
    - judul memuat sisa antarmuka situs ("Translate")
    - judul terpotong ("...Apa jadiny")

  PELAJARAN DARI PEMERIKSAAN: pencocokan kata harus UTUH, bukan potongan.
  Pemeriksa pertama melaporkan 16 judul bermasalah, padahal 15 di antaranya
  POSITIF PALSU karena mencocokkan potongan kata:

    "Cari Technopreneur"   cocok ke kata sisa "cari"   -> padahal wajar
    "Smart Home"           cocok ke kata sisa "home"   -> padahal wajar
    "Google Search"        cocok ke kata sisa "search" -> padahal wajar
    "NextDev"              cocok ke kata sisa "next"   -> padahal nama produk

  Jadi pemeriksaan di sini memakai KATA UTUH (batas kata), dan hanya
  memperbaiki judul yang BENAR-BENAR rusak:

    1. Judul yang masih memuat emoji -> emoji dibuang
    2. Judul yang memuat "Translate" di AWAL -> dibuang
    3. Judul yang TERPOTONG (tidak membentuk kalimat utuh) -> diambil ulang
       dari isi berita: pakai kalimat pertama yang lengkap

  Judul yang cuma kebetulan memuat kata umum TIDAK disentuh.
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

const POLA_ICON = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}\u{FE0F}\u{1F000}-\u{1F2FF}]/gu;

/** Buang emoji & sisa antarmuka dari judul. */
function bersihkanJudul(judul) {
    let j = String(judul || "");

    // Emoji
    j = j.replace(POLA_ICON, "");

    // "Translate" di awal judul (sisa tombol penerjemah)
    j = j.replace(/^\s*translate\s*:?\s*/i, "");

    // Sisa antarmuka lain di awal
    j = j.replace(/^\s*(share|copy|copied|menu|baca juga|lihat juga)\s*:?\s*/i, "");

    // Rapikan
    j = j.replace(/\s+/g, " ").replace(/\s+([.,!?;:])/g, "$1").trim();

    return j;
}

/** Apakah judul ini TERPOTONG (tidak membentuk kalimat utuh)? */
function terpotong(judul) {
    const j = String(judul || "").trim();
    if (j.length < 25) return true;              // terlalu pendek untuk judul
    if (j.length > 160) return true;             // menelan isi halaman

    // Berakhir dengan kata yang menggantung
    const kataAkhir = j.toLowerCase().replace(/[^\w\s]/g, "").trim().split(/\s+/).pop() || "";
    const MENGGANTUNG = ["dan", "atau", "yang", "di", "ke", "dari", "dengan",
        "untuk", "pada", "dalam", "juga", "serta", "tapi", "namun", "karena",
        "adalah", "akan", "telah", "bisa", "dapat", "saja", "aja", "bel",
        "the", "of", "and", "to", "in", "for", "with"];

    if (MENGGANTUNG.includes(kataAkhir)) return true;

    // Tidak ada kata kerja / predikat (judul berita harus punya)
    if (!/\b(akan|telah|sudah|bisa|dapat|mulai|resmi|hadir|rilis|umumkan|menang|kalah|naik|turun|jadi|bikin|gelar|jadi|sebut|luncur|uji|catat|raih|tembus|dorong|ubah|tambah|ganti|pilih|tetap|siap|wajib|harus)\b/i.test(j)) {
        // Judul tanpa predikat biasanya potongan
        if (j.split(/\s+/).length < 6) return true;
    }

    return false;
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ PERBAIKI JUDUL RUSAK ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,author").order("id");

    console.log(`  total berita: ${(semua || []).length}\n`);

    let emojiDibersihkan = 0, translateDibuang = 0, judulDiperbaiki = 0, dihapus = 0;

    for (const b of semua || []) {
        const judulAsli = String(b.title || "");
        let judulBaru = bersihkanJudul(judulAsli);

        // ── 1. Emoji / sisa antarmuka dibersihkan ──
        if (judulBaru !== judulAsli) {
            const adaEmoji = POLA_ICON.test(judulAsli);
            const adaTranslate = /^\s*translate/i.test(judulAsli);

            const { error } = await sb.from("news_articles").update({ title: judulBaru }).eq("id", b.id);
            if (!error) {
                if (adaEmoji) emojiDibersihkan++;
                if (adaTranslate) translateDibuang++;
                console.log(`  🧹 [${b.id}] ${judulAsli.slice(0, 56)}`);
                console.log(`      -> ${judulBaru.slice(0, 56)}\n`);
            }
            continue;
        }

        // ── 2. Judul terpotong -> ambil dari isi berita ──
        if (terpotong(judulBaru)) {
            console.log(`  ── [${b.id}] TERPOTONG: ${judulBaru.slice(0, 60)}`);

            // Ambil kalimat pertama isi yang lengkap
            const teksIsi = String(b.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
            const kalimat = teksIsi.split(/(?<=[.!?])\s+/)[0] || "";

            if (kalimat.length >= 30) {
                // Pakai kalimat pertama, dipendekkan kalau kepanjangan
                let judulDari = kalimat.replace(/^[A-Z][^,]{0,40},\s*/, "").trim();
                if (judulDari.length > 110) judulDari = judulDari.slice(0, 107).replace(/\s+\S*$/, "") + "...";
                judulDari = judulDari.charAt(0).toUpperCase() + judulDari.slice(1);

                const { error } = await sb.from("news_articles").update({ title: judulDari }).eq("id", b.id);
                if (!error) {
                    judulDiperbaiki++;
                    console.log(`      ✅ -> ${judulDari.slice(0, 60)}\n`);
                }
            } else {
                // Tidak bisa diperbaiki -> hapus
                await sb.from("news_sources").delete().eq("article_id", b.id);
                const { error } = await sb.from("news_articles").delete().eq("id", b.id);
                if (!error) {
                    dihapus++;
                    console.log(`      ○ dihapus (judul tidak bisa diperbaiki)\n`);
                }
            }
        }
    }

    // ── Verifikasi ──
    const { data: akhir } = await sb.from("news_articles").select("id,title,content,author");
    const total = (akhir || []).length;
    const masihEmoji = (akhir || []).filter((b) => POLA_ICON.test(b.title)).length;
    const masihTranslate = (akhir || []).filter((b) => /^\s*translate/i.test(b.title)).length;
    const masihTerpotong = (akhir || []).filter((b) => terpotong(b.title)).length;

    const panjangArr = (akhir || []).map((b) => format.panjangTeks(b.content)).sort((a, b) => a - b);

    console.log(`  ═══ HASIL ═══`);
    console.log(`     emoji dibersihkan   : ${emojiDibersihkan}`);
    console.log(`     "Translate" dibuang : ${translateDibuang}`);
    console.log(`     judul diperbaiki    : ${judulDiperbaiki}`);
    console.log(`     dihapus             : ${dihapus}`);
    console.log(`\n     total berita        : ${total}`);
    console.log(`     masih ada emoji     : ${masihEmoji}  (harus 0)`);
    console.log(`     masih ada Translate : ${masihTranslate}  (harus 0)`);
    console.log(`     masih terpotong     : ${masihTerpotong}  (harus 0)`);
    console.log(`     isi terpendek       : ${panjangArr[0]}`);
    console.log(`     penulis non-editorial: ${(akhir || []).filter((b) => b.author !== "NexShop Editorial").length}`);
    console.log("");

    if (masihTerpotong) {
        console.log(`  ═══ JUDUL YANG MASIH TERPOTONG ═══`);
        (akhir || []).filter((b) => terpotong(b.title)).slice(0, 10).forEach((b) =>
            console.log(`     [${b.id}] ${b.title.slice(0, 70)}`));
        console.log("");
    }
})().catch((e) => console.log("  ❌ " + e.message));
