/*
  UJI: HASIL TULIS ULANG SEPERTI APA? (tidak mengubah database)
  ═══════════════════════════════════════════════════════════════════════

  Menampilkan hasil penulisan ulang untuk beberapa berita SUNGGUHAN,
  supaya bisa dinilai: apakah hasilnya berita yang layak dibaca, dan
  apakah sudah bersih dari sisa kode.
*/

const lib = require("./lib-berita.js");
const tulis = require("./lib-tulis-ulang.js");

(async () => {
    const sb = lib.db();
    const { data: semua } = await sb.from("news_articles")
        .select("id, title, category, content, author")
        .order("id")
        .limit(6);

    console.log(`\n  ══════════════════════════════════════════════════════════════════════`);
    console.log(`  UJI TULIS ULANG`);
    console.log(`  ══════════════════════════════════════════════════════════════════════\n`);

    for (const b of semua) {
        // 1. Bersihkan konten lama
        const bersih = tulis.bersihkanKonten(b.content);

        // 2. Ambil kalimat yang layak
        const kalimat = tulis.kalimatBersih(bersih);

        // 3. Susun berita baru
        const judulBaru = tulis.tulisUlangJudul(b.title);
        const isiBaru = tulis.susunBerita(judulBaru, kalimat, b.category, b.author);
        const ringkas = tulis.buatRingkasan(kalimat);

        console.log(`  ══════════════════════════════════════════════════════════════════`);
        console.log(`  JUDUL  : ${judulBaru.slice(0, 70)}`);
        console.log(`  KATEGORI: ${b.category}   penulis lama: ${b.author}`);
        console.log(`  ──────────────────────────────────────────────────────────────────`);

        const panjangLama = String(b.content || "").replace(/<[^>]+>/g, " ").length;
        const panjangBaru = String(isiBaru || "").replace(/<[^>]+>/g, " ").length;
        console.log(`  panjang: ${panjangLama} kar (lama) -> ${panjangBaru} kar (baru)`);
        console.log(`  kalimat layak dipakai: ${kalimat.length} dari ${String(b.content || "").split(/(?<=[.!?])\s+/).length}`);

        // Cek sisa kode.
        //
        // PENTING: periksa TEKSNYA, bukan HTML-nya. Isi berita memang
        // memakai tag <p> sebagai penanda paragraf -- itu bukan sisa kode.
        // Memeriksa HTML mentah membuat deteksi ini selalu bilang "masih
        // ada" padahal teksnya sudah bersih.
        const teksIsi = String(isiBaru || "").replace(/<\/?p>/g, " ");
        const adaKode = /[{}]|=>|function\s*\(|setTimeout|copied\s*=|_pt\(|x-bind|data-url|data-[a-z-]+=|https?:\/\//i.test(teksIsi);
        console.log(`  sisa kode di hasil: ${adaKode ? "❌ MASIH ADA" : "✅ bersih"}`);

        console.log(`  ── ISI BARU (3 paragraf pertama) ──`);
        const paragraf = String(isiBaru || "").replace(/<\/p>\n?/g, "\n").replace(/<p>/g, "").split("\n").filter((p) => p.trim());
        paragraf.slice(0, 3).forEach((p, i) => {
            console.log(`  [${i + 1}] ${p.slice(0, 200)}${p.length > 200 ? "…" : ""}`);
        });
        console.log(`  ── RINGKASAN ──`);
        console.log(`  ${ringkas.slice(0, 160)}`);
        console.log("");
    }
})().catch((e) => console.log("  ❌ " + e.message));
