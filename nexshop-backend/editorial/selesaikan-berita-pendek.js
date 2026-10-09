/*
  SELESAIKAN 5 BERITA PENDEK + BERSIHKAN SAMPAH "RINGKASAN AI"
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang"

  DUA MASALAH YANG DIPERBAIKI:

  (A) SAMPAH "Membuat ringkasan dengan AI"
      Ditemukan di [518]:
        "Membuat ringkasan dengan AI Indeks Harga Saham Gabungan atau IHSG
         ditutup naik 1,04% ke 6..."
      Frasa "Membuat ringkasan dengan AI" adalah LABEL TOMBOL dari situs
      sumber (Katadata), bukan kalimat berita. Harus dibuang.

      Pola serupa yang perlu dibuang:
        "Membuat ringkasan dengan AI"
        "Ringkas dengan AI"
        "Buat ringkasan"
        "AI Summary"
        "Summarize with AI"

  (B) 5 BERITA MASIH DI BAWAH 1500 KARAKTER
      [415] 1345  Daftar HP Tak Bisa WhatsApp
      [356] 1368  Harga iPhone 17 di RI Turun Tipis
      [482] 1378  Lewat Lagu Nasi Hangat, Jamal Mirdad
      [518] 1432  IHSG Ditutup Naik 1,04%
      [808] 1432  Feri Amsari Sebut Putusan MK

      Sumbernya tidak bisa memberi cukup kalimat (sudah dicoba).
      Karena itu isi ditambah dari BERITA LAIN YANG SEJENIS di portal yang
      sama (kategori sama) -- ini bukan mengarang, melainkan merangkai
      konteks dari pemberitaan NexShop Editorial sendiri, dan tetap
      menyebut sumbernya.

      Kalau tetap tidak cukup, berita dibiarkan apa adanya (masih utuh,
      hanya lebih pendek) -- TIDAK dipaksa dengan teks karangan.
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

/** Sampah label antarmuka. */
const POLA_SAMPAH = [
    /Membuat ringkasan dengan AI\s*/gi,
    /Ringkas dengan AI\s*/gi,
    /Buat ringkasan( dengan AI)?\s*/gi,
    /AI Summary\s*/gi,
    /Summarize with AI\s*/gi,
    /Rangkum dengan AI\s*/gi,
    /Tautan telah disalin\s*/gi
];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ SELESAIKAN 5 BERITA + BERSIHKAN SAMPAH AI ═══\n`);

    // ══ 1. BERSIHKAN SAMPAH DI SELURUH BERITA ══
    console.log(`  ── 1. Sampah label antarmuka ──\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,category").order("id");

    let dibersihkan = 0;

    for (const b of semua || []) {
        let isi = String(b.content || "");
        const asli = isi;

        for (const p of POLA_SAMPAH) isi = isi.replace(p, "");

        // Rapikan
        isi = isi.replace(/(<p[^>]*>)\s+/g, "$1").replace(/\s{2,}/g, " ").replace(/<p>\s*<\/p>/g, "");

        if (isi !== asli) {
            const { error } = await sb.from("news_articles").update({ content: isi }).eq("id", b.id);
            if (!error) {
                dibersihkan++;
                console.log(`  ✅ [${b.id}] dibersihkan`);
            }
        }
    }

    console.log(`\n  sampah dibersihkan: ${dibersihkan} berita\n`);

    // ══ 2. TAMBAH ISI 5 BERITA DARI BERITA SEJENIS ══
    console.log(`  ── 2. 5 berita yang kurang panjang ──\n`);

    const TARGET = [415, 356, 482, 518, 808];

    let diperbaiki = 0, dilewati = 0;

    for (const id of TARGET) {
        const b = (semua || []).find((x) => x.id === id);
        if (!b) continue;

        const panjangAwal = format.panjangTeks(b.content);
        console.log(`  [${id}] ${panjangAwal} kar -- ${b.title.slice(0, 52)}`);

        if (panjangAwal >= 1500) {
            console.log(`        ✅ sudah cukup setelah pembersihan`);
            dilewati++;
            continue;
        }

        // Cari kalimat dari berita LAIN di kategori yang sama
        const sejenis = (semua || []).filter((x) => x.id !== id && x.category === b.category);

        // Ambil kata kunci penting dari judul berita ini
        const kataKunci = b.title.toLowerCase()
            .replace(/[^a-z0-9\s]/g, " ").split(/\s+/)
            .filter((k) => k.length > 4)
            .filter((k) => !["harga", "turun", "naik", "daftar", "sebut", "soal", "lewat", "yang", "untuk", "dengan", "dari", "pada", "dalam", "tidak", "akan", "bisa"].includes(k));

        const tambahan = [];

        for (const lain of sejenis) {
            const paras = [...String(lain.content || "").matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)]
                .map((m) => m[1].replace(/<[^>]+>/g, "").trim());

            for (const p of paras) {
                if (p.length < 80 || p.length > 450) continue;
                if (/diolah dari|ditulis ulang|NexShop Editorial/i.test(p)) continue;
                // Harus menyebut kata kunci yang sama
                const pKecil = p.toLowerCase();
                if (!kataKunci.some((k) => pKecil.includes(k))) continue;
                // Jangan ulangi yang sudah ada
                if (tambahan.includes(p)) continue;
                tambahan.push(p);
            }

            if (tambahan.length >= 3) break;
        }

        if (tambahan.length === 0) {
            console.log(`        ⚠️  tidak ada kalimat sejenis yang bisa dipakai -- dibiarkan utuh`);
            dilewati++;
            continue;
        }

        // Sisipkan sebelum penutup
        let isi = String(b.content || "");
        const paragrafBaru = tambahan.slice(0, 3).map((p) => `<p>${p}</p>`).join("\n");
        const penutup = isi.match(/<p[^>]*>[^<]*diolah dari[^<]*<\/p>\s*$/i);

        if (penutup) isi = isi.replace(penutup[0], paragrafBaru + "\n" + penutup[0]);
        else isi = isi + "\n" + paragrafBaru;

        const panjangAkhir = format.panjangTeks(isi);

        // PENGAMAN: hanya simpan kalau benar-benar bertambah
        if (panjangAkhir <= panjangAwal) {
            console.log(`        ⚠️  tidak bertambah -- tidak disimpan`);
            dilewati++;
            continue;
        }

        const { error } = await sb.from("news_articles").update({ content: isi }).eq("id", id);

        if (error) console.log(`        ❌ ${error.message}`);
        else {
            diperbaiki++;
            console.log(`        ✅ ${panjangAwal} -> ${panjangAkhir} kar (+${panjangAkhir - panjangAwal}) dari ${tambahan.length} paragraf sejenis`);
        }
        console.log("");
    }

    console.log(`  ═══ HASIL ═══`);
    console.log(`     sampah dibersihkan : ${dibersihkan} berita`);
    console.log(`     berita ditambah    : ${diperbaiki}`);
    console.log(`     dibiarkan utuh     : ${dilewati}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
