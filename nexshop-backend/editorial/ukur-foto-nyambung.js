/*
  UKUR: BERAPA BANYAK FOTO YANG TIDAK BERHUBUNGAN DENGAN BERITANYA?
  ═══════════════════════════════════════════════════════════════════════

  KELUHAN PEMILIK TOKO (verbatim):
    "beritanya banyak pake gambar yg ngawur yg gada hubungan ama beritanya"

  AKAR MASALAHNYA (sudah diketahui, diukur di sini untuk membuktikan):
  Waktu mengisi foto, kata kuncinya diambil dari JUDUL dengan pencocokan
  kasar. Kalau judulnya tidak memuat kata kunci yang dikenali, ia jatuh ke
  kata kunci CADANGAN yang sangat umum:
      "technology computer"  -> foto komputer acak
      "esports gaming tournament" -> foto turnamen game acak
  Jadi berita "WhatsApp hentikan dukungan Android 5.0" bisa dapat foto
  server, dan berita MPL bisa dapat foto turnamen game lain.

  YANG DIUKUR DI SINI, satu per satu untuk SEMUA berita:
    1. Nama berkas fotonya (dari Wikimedia) -- ini menunjukkan isi fotonya
    2. Judul beritanya
    3. Apakah ada KATA YANG SAMA antara nama berkas foto dan judul berita?
       Kalau tidak ada satu pun kata yang sama, hampir pasti tidak nyambung.

  Skrip ini juga mengelompokkan berita yang fotonya sama-sama "cadangan"
  supaya kelihatan berapa banyak yang perlu diganti.
*/

const lib = require("./lib-berita.js");

/** Ambil nama berkas dari URL Wikimedia, dibersihkan jadi kata-kata */
function namaBerkas(url) {
    try {
        const bagian = String(url).split("/").pop().split("?")[0];
        const tanpaEkstensi = decodeURIComponent(bagian).replace(/\.(jpg|jpeg|png|gif|webp|svg)$/i, "");
        // Buang awalan ukuran seperti "1280px-"
        return tanpaEkstensi.replace(/^\d+px-/, "");
    } catch (e) { return ""; }
}

/** Kata-kata bermakna dari sebuah teks (buang kata umum) */
function kataBermakna(teks) {
    const umum = new Set(["the", "and", "with", "for", "from", "this", "that", "will", "has", "are", "was", "new",
        "how", "why", "what", "after", "before", "over", "into", "its", "his", "her", "you", "your", "can", "not",
        "but", "all", "out", "get", "got", "make", "made", "said", "says", "one", "two", "first", "last", "best",
        "top", "more", "most", "now", "then", "than", "when", "where", "which", "who", "about", "against", "between",
        "during", "through", "yang", "dan", "di", "ke", "dari", "untuk", "dengan", "ini", "itu", "tidak", "akan",
        "bisa", "ada", "adalah", "pada", "juga", "sudah", "lebih", "dalam", "wajib", "harus", "kamu", "kita",
        "kami", "mereka", "sebuah", "oleh", "atau", "karena", "saat", "setelah", "seperti", "jadi", "banyak",
        "file", "image", "photo", "jpg", "png", "px", "commons", "wikimedia", "crop", "version", "edit"]);
    return String(teks).toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((k) => k.length > 3 && !umum.has(k));
}

(async () => {
    const sb = lib.db();
    const { data: semua } = await sb.from("news_articles")
        .select("id, slug, title, category, image_url, image_credit, author")
        .not("image_url", "is", null)
        .order("id");

    console.log(`\n  ══════════════════════════════════════════════════════════════════════════`);
    console.log(`  FOTO vs JUDUL — ${semua.length} BERITA`);
    console.log(`  ══════════════════════════════════════════════════════════════════════════\n`);

    const nyambung = [];
    const tidakNyambung = [];

    for (const b of semua) {
        const berkas = namaBerkas(b.image_url);
        const kataFoto = kataBermakna(berkas);
        const kataJudul = kataBermakna(b.title);
        const sama = kataFoto.filter((k) => kataJudul.includes(k));
        // Nama berkas sering panjang ("2019_SEA_Games_Esports_Tekken_7_MAS_vs_INA")
        const cocok = sama.length > 0;

        const baris = { id: b.id, judul: b.title, berkas, kataFoto: kataFoto.slice(0, 6), sama, kategori: b.category };
        if (cocok) nyambung.push(baris);
        else tidakNyambung.push(baris);
    }

    console.log(`  RINGKASAN`);
    console.log(`     nyambung      : ${nyambung.length}  (${Math.round(nyambung.length / semua.length * 100)}%)`);
    console.log(`     TIDAK nyambung: ${tidakNyambung.length}  (${Math.round(tidakNyambung.length / semua.length * 100)}%)`);
    console.log("");

    console.log(`  ══════════════════════════════════════════════════════════════════════════`);
    console.log(`  CONTOH YANG TIDAK NYAMBUNG (30 pertama)`);
    console.log(`  ══════════════════════════════════════════════════════════════════════════\n`);

    tidakNyambung.slice(0, 30).forEach((b, i) => {
        console.log(`  ${String(i + 1).padStart(2)}. [${b.kategori}] ${b.judul.slice(0, 66)}`);
        console.log(`      foto: ${b.berkas.slice(0, 70)}`);
        console.log(`      kata di foto: ${b.kataFoto.join(", ")}`);
        console.log("");
    });

    // Kelompokkan foto yang paling sering dipakai -- ini penanda kata kunci cadangan
    console.log(`  ══════════════════════════════════════════════════════════════════════════`);
    console.log(`  FOTO YANG PALING SERING DIPAKAI (penanda kata kunci cadangan)`);
    console.log(`  ══════════════════════════════════════════════════════════════════════════\n`);
    const hitung = {};
    semua.forEach((b) => {
        const n = namaBerkas(b.image_url);
        (hitung[n] = hitung[n] || []).push(b.title);
    });
    Object.entries(hitung).sort((a, b) => b[1].length - a[1].length).slice(0, 10).forEach(([n, judul]) => {
        console.log(`  ${String(judul.length).padStart(3)}x  ${n.slice(0, 62)}`);
        judul.slice(0, 3).forEach((j) => console.log(`         • ${j.slice(0, 60)}`));
    });
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
