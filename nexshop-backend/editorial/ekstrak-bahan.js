/*
  EKSTRAK FAKTA DARI BERITA YANG ADA — BAHAN MENTAH UNTUK DITULIS ULANG
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "smua konten hanya original foto hanya penmdukung tuagsmu hanyalah
     scraping dan buat dri ulang dr awal berita yg original pembuatnya
     wajib nexshop editorial. dan gambarnya wajib berkaitan dengan isi
     berita jika pakai foto gunakan credit"

  JADI: berita yang ada sekarang TIDAK BOLEH dipakai apa adanya. Penulisnya
  masih nama media sumber (CNN Indonesia 54, Detik Inet 43, ANTARA 21, dst)
  -- itu hasil salin, bukan tulisan NexShop.

  Skrip ini mengumpulkan BAHAN MENTAH dari setiap berita:
    - judul (untuk tahu topiknya)
    - kalimat-kalimat yang memuat FAKTA (angka, nama, tempat, waktu)
    - sumber aslinya (untuk verifikasi, BUKAN untuk disalin)

  Hasilnya dipakai untuk MENULIS ULANG, bukan untuk dipindahkan.
*/

const lib = require("./lib-berita.js");

/** Ambil kalimat yang memuat fakta: angka, nama lembaga, tempat, waktu */
function kalimatFakta(teks) {
    const bersih = String(teks).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const kalimat = bersih.split(/(?<=[.!?])\s+/).filter((k) => k.length > 30);

    const berbobot = [];
    for (const k of kalimat) {
        let nilai = 0;
        if (/\d/.test(k)) nilai += 2;                                    // ada angka
        if (/\b(miliar|triliun|juta|ribu|persen|%|rp)\b/i.test(k)) nilai += 2;   // ada nilai
        if (/\b(juta|ribu|orang|unit|perusahaan|pemerintah|menteri|presiden|direktur|kementerian|lembaga)\b/i.test(k)) nilai += 1;
        if (/\b(jakarta|indonesia|singapura|malaysia|amerika|china|eropa|asia)\b/i.test(k)) nilai += 1;
        if (/\b(tahun|bulan|hari|senin|selasa|rabu|kamis|jumat|sabtu|minggu|januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\b/i.test(k)) nilai += 1;
        if (k.length > 60 && k.length < 260) nilai += 1;                 // panjang wajar
        berbobot.push({ k, nilai });
    }
    berbobot.sort((a, b) => b.nilai - a.nilai);
    return berbobot.slice(0, 8).map((x) => x.k);
}

(async () => {
    const sb = lib.db();
    const { data: semua } = await sb.from("news_articles")
        .select("id, slug, title, category, content, author, image_url, image_credit")
        .order("id");

    const bahan = semua.map((b) => ({
        id: b.id,
        slug: b.slug,
        judul: b.title,
        kategori: b.category,
        penulisLama: b.author,
        fotoLama: b.image_url,
        kreditLama: b.image_credit,
        panjangIsi: String(b.content || "").length,
        fakta: kalimatFakta(b.content)
    }));

    console.log(`\n  ═══ BAHAN MENTAH: ${bahan.length} BERITA ═══\n`);
    console.log(`  Contoh 3 pertama:\n`);
    bahan.slice(0, 3).forEach((b) => {
        console.log(`  ── ${b.judul}`);
        console.log(`     kategori: ${b.kategori} · penulis lama: ${b.penulisLama} · ${b.panjangIsi} kar`);
        console.log(`     FAKTA (${b.fakta.length} kalimat):`);
        b.fakta.slice(0, 4).forEach((f) => console.log(`       • ${f.slice(0, 100)}`));
        console.log("");
    });

    // Simpan ke berkas supaya bisa dibaca untuk menulis ulang
    const fs = require("fs");
    const path = require("path");
    const keluar = path.join(__dirname, "bahan-mentah.json");
    fs.writeFileSync(keluar, JSON.stringify(bahan, null, 2), "utf8");
    console.log(`  ✅ bahan mentah disimpan: ${keluar}`);
    console.log(`     ukuran: ${(fs.statSync(keluar).size / 1024).toFixed(0)} KB\n`);
})().catch((e) => console.log("  ❌ " + e.message));
