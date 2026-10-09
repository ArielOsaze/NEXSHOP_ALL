/*
  BERSIHKAN DAFTAR BERITA TERKAIT DARI SITUS SUMBER
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang"

  MASALAH NYATA YANG DITEMUKAN:
    Sebagian berita memuat DAFTAR JUDUL BERITA LAIN dari situs sumber --
    itu bagian "Most Popular" / "Berita Terkait" / "More" yang ikut tersalin
    saat isi diambil. Tersalin ke 12 berita sekaligus.

    Contoh nyata di [116]:
      "4 Xbox Konfirmasi GTA 6 Tidak Akan Tersedia Streaming di PC
       5 Apa yang Harus Dilakukan Jika Driver O..."

    Itu BUKAN kalimat berita -- itu daftar berita lain, diberi nomor,
    tanpa penjelasan. Harus dibuang.

  CIRI-CIRI yang dipakai untuk mengenalinya:
    - Memuat kata "Most Popular", "More", "Baca juga", "Terkait",
      "Rekomendasi", "Berita Lainnya", "Populer"
    - Atau berupa deretan angka + judul tanpa kalimat lengkap
    - Panjang > 120 karakter tapi tidak punya struktur kalimat wajar

  CARA KERJA:
    Untuk setiap paragraf:
      1. Buang kalau memuat penanda daftar berita
      2. Buang kalau lebih dari 60% isinya adalah judul (kata benda padat,
         sedikit kata sambung, banyak huruf besar di awal frasa)

    Penghapusan dilakukan HANYA pada paragraf yang jelas-jelas daftar,
    bukan pada kalimat berita. Kalau ragu, paragraf DIBIARKAN.
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

/** Penanda jelas bahwa paragraf itu daftar berita, bukan isi berita. */
const PENANDA = [
    /Most Popular/i,
    /Berita Lainnya/i,
    /Baca juga\s*:/i,
    /Berita Terkait/i,
    /Rekomendasi( untuk)?\s*:/i,
    /Artikel Terkait/i,
    /Populer\s*:/i,
    /Trending\s*:/i,
    /Selengkapnya\s*:/i
];

/** Apakah paragraf ini deretan JUDUL (bukan kalimat berita)? */
function deretanJudul(teks) {
    const t = teks.trim();
    if (t.length < 120) return false;

    // Kalimat berita wajar punya kata sambung & tanda baca
    const kata = t.split(/\s+/);
    const jumlahKata = kata.length;

    // Hitung kalimat lengkap (berakhiran titik/koma yang wajar)
    const titik = (t.match(/[.!?]/g) || []).length;
    const koma = (t.match(/,/g) || []).length;

    // Daftar judul: banyak frasa pendek tanpa titik, banyak kata dibesarkan
    const kataKapital = kata.filter((k) => /^[A-Z][a-z]/.test(k)).length;
    const rasioKapital = kataKapital / jumlahKata;

    // Ciri daftar judul: rasio kata berhuruf besar tinggi (>45%)
    // DAN tanda titik sedikit (kurang dari 1 titik per 25 kata)
    if (rasioKapital > 0.45 && titik < jumlahKata / 25) return true;

    // Ciri lain: memuat deretan nomor + judul ("4 Xbox ... 5 Apa yang ...")
    const nomorJudul = t.match(/\b\d{1,2}\s+[A-Z][a-z]/g) || [];
    if (nomorJudul.length >= 2 && koma < 2) return true;

    return false;
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ BERSIHKAN DAFTAR BERITA TERKAIT ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content").order("id");

    let dibersihkan = 0, paragrafDibuang = 0;

    for (const b of semua || []) {
        const isi = String(b.content || "");
        const paras = [...isi.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)];

        let baru = isi;
        let buang = 0;

        for (const m of paras) {
            const teks = m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
            if (!teks) continue;

            // Jangan buang paragraf penutup
            if (/diolah dari|ditulis ulang oleh NexShop/i.test(teks)) continue;

            const adaPenanda = PENANDA.some((p) => p.test(teks));
            const judulJudul = deretanJudul(teks);

            if (adaPenanda || judulJudul) {
                baru = baru.split(m[0]).join("");
                buang++;
                console.log(`  ○  [${b.id}] dibuang: "${teks.slice(0, 68)}..."`);
            }
        }

        if (buang > 0) {
            baru = baru.replace(/\n{3,}/g, "\n\n").replace(/<p>\s*<\/p>/g, "").trim();

            // PENGAMAN: jangan simpan kalau isi jadi terlalu pendek
            const panjangBaru = format.panjangTeks(baru);
            if (panjangBaru < 1200) {
                console.log(`  ⚠️  [${b.id}] dilewati -- kalau dibuang jadi ${panjangBaru} kar (terlalu pendek)`);
                continue;
            }

            const { error } = await sb.from("news_articles").update({ content: baru }).eq("id", b.id);
            if (!error) {
                dibersihkan++;
                paragrafDibuang += buang;
                console.log(`     ✅ [${b.id}] ${buang} paragraf dibuang, panjang ${format.panjangTeks(isi)} -> ${panjangBaru}`);
            }
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     berita dibersihkan : ${dibersihkan}`);
    console.log(`     paragraf dibuang   : ${paragrafDibuang}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
