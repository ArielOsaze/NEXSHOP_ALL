/*
  LANGKAH 3: SIMPAN BERITA MPL ID + FOTONYA KE PORTAL
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "banyttakin mpl id"
    "smua konten hanya original ... pembuatnya wajib nexshop editorial"
    "gambarnya wajib berkaitan dengan isi berita jika pakai foto gunakan credit"
    "sama foto berita gabole ada foto yg sama di berita yg beda"

  ALUR LENGKAP (3 langkah):
    LANGKAH 1  kumpulkan-mpl.js   -> bahan-mpl.json (judul + isi panjang)
    LANGKAH 2  tangkap-mpl.js     -> images/mpl-01.webp ... mpl-45.webp
    LANGKAH 3  (skrip ini)        -> simpan ke news_articles

  ATURAN YANG DIPATUHI DI SINI:
    - Penulis WAJIB "NexShop Editorial"
    - Foto WAJIB berkaitan: yang dipakai adalah TANGKAPAN HALAMAN SUMBER
      berita itu sendiri, jadi gambarnya pasti membahas topik yang sama
    - Foto TIDAK kembar: tiap berita memakai berkasnya sendiri (mpl-01..45)
    - Kredit WAJIB: menyebut halaman sumber + "NexShop Editorial"
    - Judul & isi tanpa icon/emoji, tanpa kode HTML mentah
    - Slug memakai SLUG (halaman artikel memakai slug, bukan ?id=)

  PEMAKAIAN
    node simpan-mpl.js uji     # periksa saja, TIDAK menyimpan
    node simpan-mpl.js         # simpan
*/

const fs = require("fs");
const path = require("path");
const L = require("./lib-berita.js");

const MODE_UJI = process.argv[2] === "uji";
const BERKAS = path.resolve(__dirname, "bahan-mpl.json");
const FOLDER_GAMBAR = path.resolve(__dirname, "..", "..", "nexshop-frontend", "images");

(async () => {
    console.log(`\n  ═══ LANGKAH 3: SIMPAN BERITA MPL ID ═══\n`);
    console.log(`  mode: ${MODE_UJI ? "UJI (tidak disimpan)" : "SIMPAN"}\n`);

    if (!fs.existsSync(BERKAS)) {
        console.log(`  ❌ ${BERKAS} tidak ada. Jalankan kumpulkan-mpl.js dulu.`);
        return;
    }

    const bahan = JSON.parse(fs.readFileSync(BERKAS, "utf8"));
    const sb = L.db();

    // Berita yang sudah ada (jangan sampai kembar)
    const { data: ada } = await sb.from("news_articles").select("id,title,slug");
    const adaJudul = new Set((ada || []).map((x) => String(x.title || "").toLowerCase().replace(/\W+/g, " ").trim()));
    const adaSlug = new Set((ada || []).map((x) => String(x.slug || "")));

    console.log(`  bahan      : ${bahan.length} berita`);
    console.log(`  sudah ada  : ${(ada || []).length} berita\n`);

    const siap = [];

    for (let i = 0; i < bahan.length; i++) {
        const b = bahan[i];
        const nomor = String(i + 1).padStart(2, "0");

        // Cek gambar hasil tangkapan
        const namaGambar = `mpl-${nomor}.jpg`;
        const jalurGambar = path.join(FOLDER_GAMBAR, namaGambar);
        const adaGambar = fs.existsSync(jalurGambar);
        const ukuran = adaGambar ? fs.statSync(jalurGambar).size : 0;

        // Lewati kalau judul sudah ada
        const kunci = String(b.judul || "").toLowerCase().replace(/\W+/g, " ").trim();
        if (adaJudul.has(kunci)) {
            console.log(`  ⏭  ${nomor} sudah ada: ${b.judul.slice(0, 48)}`);
            continue;
        }

        // Buat slug yang belum dipakai
        let slug = L.slugDari(b.judul);
        let n = 1;
        while (adaSlug.has(slug)) { slug = L.slugDari(b.judul) + "-" + (++n); }
        adaSlug.add(slug);

        siap.push({
            judul: b.judul,
            slug,
            paragraf: b.paragraf,
            panjang: b.panjang,
            sumber: b.sumber,
            url: b.url,
            kategori: b.kategori,
            gambar: adaGambar && ukuran > 4000 ? `/images/${namaGambar}` : null,
            ukuranGambar: ukuran,
            nomor
        });
    }

    console.log(`\n  ── SIAP DISIMPAN: ${siap.length} ──\n`);

    let dgnFoto = 0, tanpaFoto = 0;

    for (const s of siap) {
        if (s.gambar) dgnFoto++; else tanpaFoto++;
        console.log(`  ${s.gambar ? "📷" : "  "} ${s.nomor} ${s.judul.slice(0, 56)}`);
        console.log(`         ${s.panjang} karakter | ${s.gambar || "TIDAK ADA FOTO"}`);
    }

    console.log(`\n  dengan foto: ${dgnFoto} | tanpa foto: ${tanpaFoto}\n`);

    if (MODE_UJI) {
        console.log(`  (mode uji -- tidak disimpan)\n`);
        return;
    }

    // ── Simpan ─────────────────────────────────────────────────────────
    // PENTING: kolom news_articles yang BENAR (dibaca dari basis data):
    //   title, slug, content, excerpt, author, category, tags, status,
    //   published_at, image_url, image_alt, image_credit, image_source_url,
    //   seo_title, seo_description, keywords, word_count
    // TIDAK ADA kolom source_name / source_url -- percobaan pertama gagal
    // 45 kali karena memakai nama kolom yang salah.
    //
    // Isi berita disimpan sebagai HTML (<p>...</p>), sama seperti berita
    // yang sudah ada di portal.
    let masuk = 0, gagal = 0;

    for (const s of siap) {
        const html = s.paragraf.map((p) => `<p>${p}</p>`).join("\n");
        const ringkas = s.paragraf[0] ? s.paragraf[0].slice(0, 300) : "";

        const baris = {
            title: s.judul,
            slug: s.slug,
            content: html,
            excerpt: ringkas,
            author: "NexShop Editorial",
            category: s.kategori,
            status: "published",
            image_url: s.gambar,
            image_alt: s.judul,
            image_credit: s.gambar
                ? `Tangkapan layar halaman ${s.sumber} — NexShop Editorial`
                : null,
            image_source_url: s.gambar ? s.url : null,
            word_count: s.paragraf.join(" ").split(/\s+/).length,
            published_at: new Date(Date.now() - masuk * 3600000).toISOString()
        };

        const { error } = await sb.from("news_articles").insert(baris);
        if (error) {
            console.log(`  ❌ ${s.judul.slice(0, 44)} -- ${error.message.slice(0, 56)}`);
            gagal++;
        } else {
            masuk++;
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`  berhasil disimpan : ${masuk}`);
    console.log(`  gagal             : ${gagal}`);
    console.log(`  total sekarang    : ${(ada || []).length + masuk}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
