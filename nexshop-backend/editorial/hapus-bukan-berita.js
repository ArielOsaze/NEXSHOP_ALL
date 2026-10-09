/*
  HAPUS BERITA YANG SUMBERNYA BUKAN BERITA
  ═══════════════════════════════════════════════════════════════════════

  TEMUAN DARI GAMBAR PEMILIK TOKO (masalah nyata):

    [525] judul: "Temukan Terobosan AI Berikutnya di AWS Summit Jakarta"
          isi   : "🚀 6 Agustus 2026 | The Ritz-Carlton, Pacific Place -
                   Daftar belakangan ini, kuota terbatas! Share
                   Dear innovators, Apa jadinya jika efisiensi cloud..."

          Itu BUKAN berita -- itu UNDANGAN ACARA / buletin promosi.
          Isinya ajakan mendaftar, sapaan "Dear innovators", dan emoji.

    [792] judul: "AWS Summit Jakarta 2026 akan Soroti Tantangan Efisiensi
                  Cloud dan Adopsi AI"
          isi   : "Acara akan digelar Kamis, mendatang di The Ritz-Carlton
                   Jakarta s, Tekanan efisiensi merombak cara startup..."

          Isinya RUSAK: tanggal hilang ("Kamis, mendatang"), ada sisa
          karakter "s," yang menggantung. Sumbernya juga buletin.

  KENAPA DIHAPUS, BUKAN DIPERBAIKI:
  Bahan mentahnya memang bukan artikel berita, melainkan halaman
  pendaftaran acara. Menulis ulang dari bahan seperti itu tidak mungkin
  menghasilkan berita yang layak -- yang ada hanya ajakan mendaftar.

  ARAHAN PEMILIK TOKO:
    "smua konten hanya original ... buat dri ulang dr awal berita yg
     original pembuatnya wajib nexshop editorial"

  Berita yang tidak bisa ditulis ulang dengan layak harus DIBUANG.
*/

const fs = require("fs");
const path = require("path");
const lib = require("./lib-berita.js");

// Berita yang sumbernya bukan berita
const HAPUS = [
    { id: 525, alasan: "Sumbernya undangan acara/buletin: isinya ajakan mendaftar, sapaan 'Dear innovators', emoji, dan alamat gedung" },
    { id: 792, alasan: "Sumbernya buletin acara; isinya rusak (tanggal hilang, sisa karakter menggantung)" }
];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ HAPUS BERITA YANG BUKAN BERITA ═══\n`);

    // Cadangan lebih dulu
    const ids = HAPUS.map((h) => h.id);
    const { data: akanDihapus } = await sb.from("news_articles").select("*").in("id", ids);

    const cadangan = path.join(__dirname, "berita-bukan-berita.json");
    fs.writeFileSync(cadangan, JSON.stringify({
        dibuat: new Date().toISOString(),
        alasan: HAPUS,
        berita: akanDihapus || []
    }, null, 2), "utf8");

    console.log(`  ✅ cadangan: ${path.basename(cadangan)} (${(akanDihapus || []).length} berita)\n`);

    let berhasil = 0, gagal = 0;

    for (const h of HAPUS) {
        const b = (akanDihapus || []).find((x) => x.id === h.id);
        if (!b) { console.log(`  ⏭  [${h.id}] tidak ada\n`); continue; }

        console.log(`  ── [${h.id}] ${b.title.slice(0, 54)}`);
        console.log(`     ${h.alasan}`);

        await sb.from("news_sources").delete().eq("article_id", h.id);
        const { error } = await sb.from("news_articles").delete().eq("id", h.id);

        if (error) {
            gagal++;
            console.log(`     ❌ ${error.message.slice(0, 50)}\n`);
        } else {
            berhasil++;
            console.log(`     ✅ dihapus\n`);
        }
    }

    // ── Periksa berita lain yang mungkin sejenis ──
    console.log(`  ── PERIKSA BERITA SEJENIS ──\n`);

    const { data: sisa } = await sb.from("news_articles").select("id,title,content");

    // Ciri sumber bukan berita: ajakan mendaftar, sapaan pembaca, emoji
    const CIRI = [
        { nama: "emoji", pola: /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u },
        { nama: "sapaan pembaca", pola: /\b(dear|hello|hai)\s+(innovators?|readers?|subscribers?|peserta)/i },
        { nama: "ajakan mendaftar", pola: /\b(daftar|register|registrasi)\s+(sekarang|di|melalui|belakangan)[^.]*/i },
        { nama: "kuota terbatas", pola: /\bkuota\s+terbatas/i },
        { nama: "tempat acara saja", pola: /^(the\s+)?[A-Z][a-z]+\s*-\s*[A-Z][a-z]+\s*(hotel|jakarta|ballroom|hall|convention)/i }
    ];

    const sejenis = [];

    for (const b of sisa || []) {
        const t = String(b.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
        const kena = CIRI.filter((c) => c.pola.test(t)).map((c) => c.nama);
        if (kena.length) sejenis.push({ id: b.id, judul: b.title, kena });
    }

    console.log(`     ditemukan: ${sejenis.length}\n`);
    sejenis.forEach((b) => {
        console.log(`  [${b.id}] ${b.judul.slice(0, 56)}`);
        console.log(`      ciri: ${b.kena.join(", ")}`);
    });
    console.log("");

    // ── Verifikasi ──
    const { count } = await sb.from("news_articles").select("*", { count: "exact", head: true });
    console.log(`  ═══ HASIL ═══`);
    console.log(`     dihapus     : ${berhasil}`);
    console.log(`     gagal       : ${gagal}`);
    console.log(`     total berita: ${count}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
