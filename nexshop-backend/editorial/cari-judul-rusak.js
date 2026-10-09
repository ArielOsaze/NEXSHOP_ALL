/*
  CARI JUDUL BERITA YANG RUSAK
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "kemudian berita dan judul berita gabole pake icon"

  TEMUAN DARI GAMBAR PEMILIK TOKO (masalah nyata):
    - "Translate 🚀 Temukan Terobosan AI Berikutnya"  -> ada kata "Translate"
      dan emoji roket masih lolos
    - "Carlton, Pacific Place - Daftar bel"           -> judul tidak nyambung
    - "Jadinya Efisiensi Cloud Apa jadiny"            -> judul terpotong

  Sebabnya: judul diambil apa adanya dari halaman sumber, termasuk sisa
  teks antarmuka situs ("Translate", "Daftar bel...", "Apa jadinya...")
  dan emoji dari media sosial.

  Skrip ini mencari SEMUA judul yang bermasalah:
    1. Memuat emoji / icon
    2. Memuat kata sisa antarmuka: Translate, Share, Copy, Baca, Menu, dll
    3. Terpotong (berakhir dengan kata yang menggantung)
    4. Terlalu pendek atau tidak berbentuk judul berita
*/

const lib = require("./lib-berita.js");

const POLA_ICON = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}\u{FE0F}\u{1F000}-\u{1F2FF}]/gu;

// Sisa teks antarmuka situs yang tidak boleh ada di judul
const KATA_SISA = [
    "translate", "share", "copy", "copied", "menu", "login", "sign in",
    "subscribe", "newsletter", "advertisement", "sponsored", "baca juga",
    "baca selengkapnya", "selengkapnya", "klik di sini", "download",
    "unduh", "install", "daftar bel", "daftar sekarang", "loading",
    "scroll", "next", "prev", "previous", "home", "beranda", "search",
    "cari", "follow", "subscribe", "comments", "komentar", "view all",
    "lihat semua", "more", "selengkapnya", "bagikan", "salin",
    "apa jadiny", "apa jadinya", "ternyata begini", "begini cara",
    "kok bisa", "emang bisa", "gimana", "kayak gimana"
];

// Judul yang berakhir menggantung (terpotong)
const AKHIR_MENGGANTUNG = [
    "dan", "atau", "yang", "di", "ke", "dari", "dengan", "untuk", "pada",
    "dalam", "ini", "itu", "juga", "serta", "tapi", "namun", "karena",
    "bel", "adalah", "akan", "telah", "bisa", "dapat", "saja", "aja",
    "the", "of", "and", "to", "in", "for", "with", "a", "an"
];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ CARI JUDUL BERITA RUSAK ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,author,image_url").order("id");

    console.log(`  total berita: ${(semua || []).length}\n`);

    const rusak = [];

    for (const b of semua || []) {
        const j = String(b.title || "");
        const jl = j.toLowerCase();
        const alasan = [];

        // 1. Emoji / icon
        if (POLA_ICON.test(j)) alasan.push("memuat emoji/icon");

        // 2. Kata sisa antarmuka
        const sisaKetemu = KATA_SISA.filter((k) => jl.includes(k));
        if (sisaKetemu.length) alasan.push(`memuat kata sisa: ${sisaKetemu.join(", ")}`);

        // 3. Terpotong (kata terakhir menggantung)
        const kataAkhir = jl.replace(/[^\w\s]/g, "").trim().split(/\s+/).pop() || "";
        if (AKHIR_MENGGANTUNG.includes(kataAkhir)) alasan.push(`terpotong (berakhir "${kataAkhir}")`);

        // 4. Terlalu pendek untuk judul berita
        if (j.length < 25) alasan.push(`terlalu pendek (${j.length} karakter)`);

        // 5. Terlalu panjang (kemungkinan menelan isi halaman)
        if (j.length > 160) alasan.push(`terlalu panjang (${j.length} karakter)`);

        // 6. Mengandung banyak tanda hubung / garis miring beruntun
        if (/[-–—]{2,}|\/{2,}|\.{3,}/.test(j)) alasan.push("memuat tanda baca beruntun");

        if (alasan.length) rusak.push({ ...b, alasan });
    }

    console.log(`  ═══ JUDUL BERMASALAH: ${rusak.length} ═══\n`);

    rusak.forEach((b) => {
        console.log(`  [${b.id}] ${b.title.slice(0, 78)}`);
        console.log(`      ${b.alasan.join(" | ")}\n`);
    });

    // Simpan daftar
    const fs = require("fs");
    const path = require("path");
    fs.writeFileSync(path.join(__dirname, "judul-rusak.json"),
        JSON.stringify({ dibuat: new Date().toISOString(), jumlah: rusak.length, daftar: rusak }, null, 2), "utf8");

    console.log(`  disimpan: judul-rusak.json\n`);
})().catch((e) => console.log("  ❌ " + e.message));
