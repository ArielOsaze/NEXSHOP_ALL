/*
  SIAPKAN BAHAN UNTUK DITULIS ULANG — DIPECAH JADI BEBERAPA BERKAS
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "smua konten hanya original foto hanya penmdukung tuagsmu hanyalah
     scraping dan buat dri ulang dr awal berita yg original pembuatnya
     wajib nexshop editorial"

  KENAPA DIPECAH: 164 berita terlalu banyak untuk satu berkas kerja.
  Dipecah jadi beberapa berkas supaya bisa ditulis bertahap.

  YANG DISIAPKAN untuk setiap berita:
    - id & judul (untuk penanda)
    - kategori
    - FAKTA: kalimat yang memuat angka, nama, tempat, waktu, kutipan
      (sudah dibersihkan dari sisa HTML & JavaScript)
    - sumber asli (untuk REFERENSI di akhir berita)

  Yang TIDAK disiapkan: kalimat asli utuh. Yang ditulis ulang hanya
  faktanya -- kalimatnya dibuat baru.
*/

const fs = require("fs");
const path = require("path");
const lib = require("./lib-berita.js");
const tulis = require("./lib-tulis-ulang.js");

const KELUAR = path.join(__dirname, "kerja");
if (!fs.existsSync(KELUAR)) fs.mkdirSync(KELUAR, { recursive: true });

(async () => {
    const sb = lib.db();
    const { data: semua } = await sb.from("news_articles")
        .select("id, slug, title, category, content, author")
        .order("id");

    // Ambil daftar sumber untuk referensi
    const { data: sumberSemua } = await sb.from("news_sources").select("article_id, source_name, source_url");
    const sumberPer = {};
    (sumberSemua || []).forEach((s) => { sumberPer[s.article_id] = s; });

    const bahan = [];
    let tanpaFakta = 0;

    for (const b of semua) {
        const bersih = tulis.bersihkanKonten(b.content);
        const kalimat = tulis.kalimatBersih(bersih);

        // Ambil kalimat berfakta, urutkan berdasarkan bobot
        const berbobot = kalimat
            .map((k) => ({ k, n: tulis.bobotFakta(k) }))
            .sort((a, b2) => b2.n - a.n);

        // Ambil sampai 14 kalimat terbaik
        const fakta = berbobot.slice(0, 14).map((x) => x.k);

        if (fakta.length < 3) { tanpaFakta++; continue; }

        bahan.push({
            id: b.id,
            judul: b.title,
            kategori: b.category,
            fakta,
            sumber: sumberPer[b.id] ? { nama: sumberPer[b.id].source_name, url: sumberPer[b.id].source_url } : null
        });
    }

    console.log(`\n  ═══ BAHAN SIAP ═══`);
    console.log(`     total berita   : ${semua.length}`);
    console.log(`     siap ditulis   : ${bahan.length}`);
    console.log(`     fakta < 3      : ${tanpaFakta}  (dilewati, tidak cukup bahan)`);

    // Pecah jadi beberapa berkas
    const PER_BERKAS = 20;
    let nomor = 0;
    for (let i = 0; i < bahan.length; i += PER_BERKAS) {
        nomor++;
        const bagian = bahan.slice(i, i + PER_BERKAS);
        const nama = path.join(KELUAR, `bahan-${String(nomor).padStart(2, "0")}.json`);
        fs.writeFileSync(nama, JSON.stringify(bagian, null, 2), "utf8");
        console.log(`     ${path.basename(nama)}: ${bagian.length} berita (id ${bagian[0].id}-${bagian[bagian.length - 1].id})`);
    }

    // Ringkasan untuk dibaca cepat
    const ringkas = bahan.map((b) => ({
        id: b.id,
        judul: b.judul,
        kategori: b.kategori,
        jumlahFakta: b.fakta.length,
        sumber: b.sumber ? b.sumber.nama : "(tidak ada)"
    }));
    fs.writeFileSync(path.join(KELUAR, "_ringkasan.json"), JSON.stringify(ringkas, null, 2), "utf8");

    console.log(`\n  ✅ ${nomor} berkas bahan di ${KELUAR}`);
    console.log(`     + _ringkasan.json (daftar semua judul)\n`);
})().catch((e) => console.log("  ❌ " + e.message));
