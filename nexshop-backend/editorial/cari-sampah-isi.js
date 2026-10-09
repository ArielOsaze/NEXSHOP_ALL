/*
  CARI SAMPAH YANG MASIH TERTINGGAL DI ISI BERITA
  ═══════════════════════════════════════════════════════════════════════

  TEMUAN DARI GAMBAR PEMILIK TOKO (nyata):
    Isi berita [792] masih memuat:
      "Translate AWS Summit Jakarta 2026 akan Soroti...
       The Ritz-Carlton Jakarta Jul 17, 2026 1 Share
       Dear subscribers,
       Bagi Startup Persoalannya Tekanan efisiensi..."

  Sampah itu berasal dari halaman sumber:
    - "Translate"       = tombol penerjemah Google
    - "Share"           = tombol bagikan
    - "Dear subscribers"= sapaan buletin
    - "Bagi Startup"    = label kategori
    - tanggal & angka   = metadata halaman

  Pembersih sebelumnya sudah menyaring banyak pola, tapi belum semuanya.
  Skrip ini MENCARI dulu (tidak langsung mengubah), supaya bisa dilihat
  apa saja yang masih bocor.
*/

const lib = require("./lib-berita.js");

// Pola sampah yang dicari di dalam isi berita
const POLA = [
    { nama: "Translate", pola: /\btranslate\b/i },
    { nama: "Share / Copy", pola: /\b(share|copy|salin)\b/i },
    { nama: "Dear subscribers", pola: /dear\s+(subscriber|reader|readers)/i },
    { nama: "Label kategori sumber", pola: /\b(bagi startup|bagi pengguna|bagi pembaca|bagi anda)\b/i },
    { nama: "Metadata tanggal", pola: /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\s+\d{1,2},\s+\d{4}\b/i },
    { nama: "URL mentah", pola: /https?:\/\/[^\s<"]{15,}/i },
    { nama: "sisa kode JS", pola: /(setTimeout|copied\s*=|function\s*\(|=>\s*\{)/i },
    { nama: "atribut HTML bocor", pola: /(data-[a-z-]+=|onclick=|aria-[a-z-]+=)/i },
    { nama: "Daftar Isi", pola: /\bdaftar isi\b/i },
    { nama: "URL berhasil disalin", pola: /url berhasil disalin/i },
    { nama: "Baca juga", pola: /\bbaca juga\b/i },
    { nama: "Klik di sini", pola: /\bklik di sini\b/i },
    { nama: "Ikuti kami", pola: /\b(ikuti|follow)\s+(kami|akun)/i },
    { nama: "Subscriber / Subscribe", pola: /\bsubscrib/i },
    { nama: "Advertisement", pola: /\b(advertisement|advertorial|sponsored)\b/i },
    { nama: "Nomor halaman", pola: /\bhalaman\s+\d+\s+(dari|of)\s+\d+/i },
    { nama: "Tombol navigasi", pola: /\b(selanjutnya|sebelumnya|berikutnya)\s*[»›>]/i }
];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ CARI SAMPAH DI ISI BERITA ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content").order("id");

    console.log(`  total berita: ${(semua || []).length}\n`);

    const temuan = [];
    const hitung = {};

    for (const b of semua || []) {
        const teks = String(b.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
        const kena = [];

        for (const p of POLA) {
            const m = teks.match(p.pola);
            if (m) {
                kena.push({ nama: p.nama, contoh: String(m[0]).slice(0, 50) });
                hitung[p.nama] = (hitung[p.nama] || 0) + 1;
            }
        }

        if (kena.length) temuan.push({ ...b, kena, teksAwal: teks.slice(0, 200) });
    }

    console.log(`  ═══ HASIL: ${temuan.length} berita memuat sampah ═══\n`);

    if (temuan.length === 0) {
        console.log(`  ✅ tidak ada sampah yang tertinggal\n`);
        return;
    }

    console.log(`  ── jenis sampah ──`);
    Object.entries(hitung).sort((a, b) => b[1] - a[1]).forEach(([n, c]) =>
        console.log(`     ${String(c).padStart(3)}  ${n}`));
    console.log("");

    console.log(`  ── 12 contoh ──`);
    temuan.slice(0, 12).forEach((b) => {
        console.log(`  [${b.id}] ${b.title.slice(0, 56)}`);
        b.kena.forEach((k) => console.log(`      ⚠️  ${k.nama}: "${k.contoh}"`));
        console.log(`      awal isi: ${b.teksAwal.slice(0, 110)}`);
        console.log("");
    });

    const fs = require("fs");
    const path = require("path");
    fs.writeFileSync(path.join(__dirname, "sampah-isi.json"),
        JSON.stringify({ dibuat: new Date().toISOString(), jumlah: temuan.length, hitung, id: temuan.map((b) => b.id) }, null, 2), "utf8");
    console.log(`  disimpan: sampah-isi.json\n`);
})().catch((e) => console.log("  ❌ " + e.message));
