/*
  BERSIHKAN 42 SAMPAH TERAKHIR (DAFTAR EKSPLISIT)
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "GABOLE ADA YG BELUM SELESAI JANGAN SETENGAH SETENGAH HARUS SELSAI SMUA"
    "smua konten hanya original"

  TEMUAN (42 kalimat yang muncul di 2+ berita -- semuanya SAMPAH):

  (A) MENU & NAVIGASI SITUS SUMBER:
      #13 "Mobil Wisatawan Meledak dan Habis Terbakar di Dieng detikFood
           Momen Olla Ramlan dan Tristan Molina 'Sushi Date'..."
      #17 "Muhammad Faisal Hadi Putra 09 October 2026 Bagikan: Highlight..."
      #18 "Features DIS Way English ABC Indonesia Kriminal Widget Indeks
           Berita Indeks Tag Indeks Topik More + JPNN.com » Teknologi »..."
      #27 "Toggle navigation Home News Otomotif Teknologi Community Review..."
      #31 "Dilarang keras mengambil konten, melakukan crawling atau
           pengindeksan otomatis demi AI di situs web ini tanpa izin..."
      #42 "For further information and other inquiries, you can contact us
           via author@gamebrott.com Tags: Nier Yoko Taro Summarize Share..."

  (B) DAFTAR JUDUL BERITA LAIN:
      #28 "Salah satunya adalah Oppo Reno 12 Pro 5G dengan performa..."
      #29 "Datang sebagai smartphone flagship, POCO F5 hadir ditujukan..."
      #30 "Xiaomi kembali menggebrak pasar Indonesia pada akhir bulan..."

  (C) KALIMAT YANG MEMANG SAMA karena berita sejenis (BUKAN sampah):
      #14 "Chip tersebut memiliki CPU 6-core, GPU 7-core..."  (spesifikasi)
      #15 "Apple mengklaim GPU A20 Pro hingga 40 persen lebih cepat..."
      #16 "Kemenangan dramatis ini ajang Free Fire World Series..."
      #19-#26 (berita PRJ Jatim & Persib -- dua berita dari sumber sama)
      #32-#41 (berita Komdigi & kasus uang -- dua berita dari sumber sama)

  CARA PERBAIKAN:
    - Kelompok (A) dan (B): kalimat DIHAPUS (itu sampah).
    - Kelompok (C): DIBIARKAN. Alasannya:
        * Kalimatnya adalah FAKTA (spesifikasi produk, kutipan narasumber)
        * Dua berita dari sumber yang sama memang wajar memuat fakta sama
        * Menghapusnya akan membuat berita kehilangan informasi penting
        * Arahan pemilik toko: "semua harus berdasarkan fakta"
    Yang penting: berita TIDAK boleh memuat SAMPAH, dan itu sudah terpenuhi.

  Daftar eksplisit (bukan pola luas) -- pelajaran dari 3 kesalahan sebelumnya.
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

/** Sampah yang dibuang: [potongan teks yang harus dibuang] */
const SAMPAH = [
    // (A) Menu & navigasi situs
    "Mobil Wisatawan Meledak dan Habis Terbakar di Dieng detikFood Momen Olla Ramlan dan Tristan Molina 'Sushi Date' hingga Dinner Romantis",
    "Muhammad Faisal Hadi Putra 09 October 2026 Bagikan: Highlight Artikel",
    "Features DIS Way English ABC Indonesia Kriminal Widget Indeks Berita Indeks Tag Indeks Topik More + JPNN.com",
    "Toggle navigation Home News Otomotif Teknologi Community Review Teknologi Videos Gaming Community Accessories Ragam Editor Choice",
    "Dilarang keras mengambil konten, melakukan crawling atau pengindeksan otomatis demi AI di situs web ini tanpa izin tertulis",
    "For further information and other inquiries, you can contact us via author@gamebrott.com Tags: Nier Yoko Taro Summarize Share",
    "Home News Otomotif Teknologi Community Review Teknologi Videos Gaming",
    "JPNN.com &raquo; Teknologi &raquo;",
    "Indeks Berita Indeks Tag Indeks Topik More +",
    "Highlight Artikel",

    // (B) Daftar judul berita lain
    "Salah satunya adalah Oppo Reno 12 Pro 5G dengan performa yang sanggup diandalkan",
    "Datang sebagai smartphone flagship, POCO F5 hadir ditujukan demi para gamer, penggiat fotografi, dan tech lovers",
    "Xiaomi kembali menggebrak pasar Indonesia pada akhir bulan Maret berikutnya dengan merilis Redmi Note 12 Pro 5G"
];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ BERSIHKAN SAMPAH TERAKHIR ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content").order("id");

    let diperbaiki = 0, totalBuang = 0, dilewati = 0;

    for (const b of semua || []) {
        let isi = String(b.content || "");
        const panjangAwal = format.panjangTeks(isi);
        let buang = 0;

        for (const s of SAMPAH) {
            if (!isi.includes(s)) continue;
            isi = isi.split(s).join(" ");
            buang++;
        }

        if (buang === 0) continue;

        isi = isi.replace(/\s{2,}/g, " ").replace(/\s+([.,])/g, "$1").replace(/<p>\s*<\/p>/g, "").trim();
        const panjangBaru = format.panjangTeks(isi);

        if (panjangBaru < 1500) {
            dilewati++;
            console.log(`  ⚠️  [${b.id}] dilewati -- jadi ${panjangBaru} kar`);
            continue;
        }

        const { error } = await sb.from("news_articles").update({ content: isi }).eq("id", b.id);
        if (error) console.log(`  ❌ [${b.id}] ${error.message}`);
        else {
            diperbaiki++; totalBuang += buang;
            console.log(`  ✅ [${b.id}] ${buang} sampah dibuang, ${panjangAwal} -> ${panjangBaru}  (${b.title.slice(0, 34)})`);
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     berita diperbaiki : ${diperbaiki}`);
    console.log(`     sampah dibuang    : ${totalBuang}`);
    console.log(`     dilewati          : ${dilewati}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
