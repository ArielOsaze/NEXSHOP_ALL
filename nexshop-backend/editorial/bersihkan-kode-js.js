/*
  BERSIHKAN KODE JAVASCRIPT & URL YANG BOCOR KE ISI BERITA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang"

  TEMUAN NYATA (9 berita, sudah diperiksa satu per satu):

  (A) KODE JAVASCRIPT YANG BOCOR -- 6 berita: 315, 320, 326, 334, 345, 683
      Isinya memuat potongan kode tombol "copy link" dari situs sumber:
        "...rue; setTimeout(() => copied = false, 2000); }); _pt(this)"
         data-url="https://inet.detik.com/cyberlife/d-8700159/sering-naik..."
      Itu KODE PROGRAM, bukan kalimat berita.

  (B) URL MENTAH DI DALAM KALIMAT -- 3 berita: 327, 368, 817
      [327] "...dapat dilihat melalui halaman resmi iBox di
             https://ibox.co.id/page/iphone-18-pro-registration ."
      [368] "...Kunjungi https://shopee.co.id/m/apple-launch-oct26 dan..."
      [817] "...to sunset Rainbow Six Mobile. https://t.co/qbegNNNoUG
             &mdash; Rainbow Six Mobile (@Rainbow6Mobile) October 8..."

      Untuk [817], itu TWEET yang disalin mentah (termasuk tautan pendek).
      Untuk [327] dan [368], URL-nya bagian dari kalimat berita yang sah --
      jadi hanya URL-nya yang dibuang, kalimatnya tetap.

  CARA KERJA:
    Daftar ID eksplisit (bukan pola luas) -- pelajaran dari 3 kesalahan
    sebelumnya yang merusak 106+ berita karena pola terlalu luas.
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

/** Pembersihan per berita: [id, daftar penggantian] */
const PERBAIKAN = [
    // (A) Kode JavaScript bocor
    [315, [[/true; setTimeout\(\(\) => copied = false, 2000\); \}\); _pt\(this\)"\s*data-url="[^"]*"\s*/gi, " "]]],
    [320, [[/true; setTimeout\(\(\) => copied = false, 2000\); \}\); _pt\(this\)"\s*data-url="[^"]*"\s*/gi, " "]]],
    [326, [[/true; setTimeout\(\(\) => copied = false, 2000\); \}\); _pt\(this\)"\s*data-url="[^"]*"\s*/gi, " "]]],
    [334, [[/true; setTimeout\(\(\) => copied = false, 2000\); \}\); _pt\(this\)"\s*data-url="[^"]*"\s*/gi, " "]]],
    [345, [[/true; setTimeout\(\(\) => copied = false, 2000\); \}\); _pt\(this\)"\s*data-url="[^"]*"\s*/gi, " "]]],
    [683, [[/true; setTimeout\(\(\) => copied = false, 2000\); \}\); _pt\(this\)"\s*data-url="[^"]*"\s*/gi, " "]]],

    // (B) URL mentah di dalam kalimat -- hanya URL-nya dibuang
    [327, [[/\s*https:\/\/ibox\.co\.id\/[^\s.]*\s*/gi, " "]]],
    [368, [[/\s*https:\/\/shopee\.co\.id\/[^\s.]*\s*/gi, " "]]],

    // [817] tweet mentah: URL pendek + atribusi Twitter dibuang
    [817, [
        [/\s*https:\/\/t\.co\/[A-Za-z0-9]+\s*/gi, " "],
        [/\s*&mdash;\s*/gi, " — "],
        [/\s*\(@[A-Za-z0-9_]+\)\s*/gi, " "],
        [/\bOctober\s+8,?\s*\d{4}?\b/gi, " "],
        [/\bwe have made the difficult decision to sunset\b/gi, " "]
    ]]
];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ BERSIHKAN KODE JS & URL BOCOR ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content").order("id");

    let diperbaiki = 0, gagal = 0;

    for (const [id, daftar] of PERBAIKAN) {
        const b = (semua || []).find((x) => x.id === id);
        if (!b) { console.log(`  ⚠️  [${id}] tidak ada`); continue; }

        let isi = String(b.content || "");
        const panjangAwal = format.panjangTeks(isi);
        let ubah = 0;

        for (const [pola, ganti] of daftar) {
            const sebelum = isi;
            isi = isi.replace(pola, ganti);
            if (isi !== sebelum) ubah++;
        }

        if (ubah === 0) { console.log(`  ⚠️  [${id}] tidak ada yang cocok`); continue; }

        isi = isi.replace(/\s{2,}/g, " ").replace(/\s+([.,])/g, "$1").replace(/<p>\s*<\/p>/g, "").trim();
        const panjangBaru = format.panjangTeks(isi);

        const { error } = await sb.from("news_articles").update({ content: isi }).eq("id", id);
        if (error) { gagal++; console.log(`  ❌ [${id}] ${error.message}`); }
        else {
            diperbaiki++;
            console.log(`  ✅ [${id}] ${ubah} pola dibersihkan, ${panjangAwal} -> ${panjangBaru}`);
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     diperbaiki : ${diperbaiki}`);
    console.log(`     gagal      : ${gagal}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
