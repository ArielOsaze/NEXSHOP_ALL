/*
  PERBAIKI PENCARIAN FOTO: TOPIK KEUANGAN + COCOK DI NAMA BERKAS
  ═══════════════════════════════════════════════════════════════════════

  DUA MASALAH YANG DITEMUKAN:

  1. TOPIK KEUANGAN TIDAK ADA
     Berita "IHSG Ditutup Naik 1,04%" mendapat foto GUNUNG SINDORO.
     Sebabnya: tidak ada topik untuk pasar saham, jadi pencarian jatuh ke
     kata "crossing" yang cocok ke apa saja.
     Perbaikan: tambahkan topik keuangan, pasar modal, bank, dan ekonomi.

  2. COCOK DI DESKRIPSI TERLALU LONGGAR
     Deskripsi berkas Wikimedia sering panjang dan memuat banyak kata,
     sehingga kata kunci apa pun bisa "cocok". Akibatnya foto gunung bisa
     lolos untuk berita saham.
     Perbaikan: kata kunci harus muncul di NAMA BERKAS. Deskripsi hanya
     dipakai sebagai penambah nilai, bukan penentu kelolosan.
*/

const fs = require("fs");
const path = require("path");

const F = path.join(__dirname, "lib-foto-nyambung.js");
let s = fs.readFileSync(F, "utf8");

// ── 1. Tambahkan topik keuangan & ekonomi ke daftar TOPIK ──
const tambahan = `
    // ── Keuangan, pasar modal, dan ekonomi ──
    { kunci: ["ihsg", "indeks harga saham", "bursa efek", "bei ", "idx "],
      cari: ["Indonesia Stock Exchange building", "Jakarta Stock Exchange"] },
    { kunci: ["saham", "emiten", "pasar modal", "reksa dana"],
      cari: ["stock market trading floor", "stock exchange building"] },
    { kunci: ["rupiah", "nilai tukar", "kurs"],
      cari: ["Indonesian rupiah banknotes"] },
    { kunci: ["bank indonesia", "bi rate", "suku bunga"],
      cari: ["Bank Indonesia building"] },
    { kunci: ["ojk", "otoritas jasa keuangan"],
      cari: ["Otoritas Jasa Keuangan building"] },
    { kunci: ["inflasi", "deflasi"], cari: ["inflation economy graph"] },
    { kunci: ["pajak", "djp"], cari: ["tax office Indonesia"] },
    { kunci: ["anggaran", "apbn", "belanja negara"],
      cari: ["Indonesian government budget"] },
    { kunci: ["investasi", "investor"], cari: ["investment business meeting"] },
    { kunci: ["ekonomi", "pertumbuhan ekonomi"], cari: ["economy business city"] },
    { kunci: ["umkm", "usaha mikro"], cari: ["small business market Indonesia"] },
    { kunci: ["kredit", "pinjaman", "utang"], cari: ["bank loan finance"] },

    // ── Energi & lingkungan ──
    { kunci: ["listrik", "pln"], cari: ["electricity power lines"] },
    { kunci: ["energi terbarukan", "panel surya", "solar"],
      cari: ["solar panel renewable energy"] },
    { kunci: ["batu bara"], cari: ["coal mining"] },
    { kunci: ["iklim", "perubahan iklim"], cari: ["climate change environment"] },
    { kunci: ["polusi", "emisi"], cari: ["air pollution factory"] },

    // ── Kesehatan & gaya hidup ──
    { kunci: ["kesehatan", "penyakit", "virus", "vaksin"],
      cari: ["healthcare medical hospital"] },
    { kunci: ["earbuds", "earphone", "headset"], cari: ["headphones earphones"] },
    { kunci: ["olahraga", "sepak bola", "futsal", "voli"],
      cari: ["sports stadium Indonesia"] },

    // ── Pendidikan & pemerintahan ──
    { kunci: ["pendidikan", "sekolah", "kampus", "mahasiswa"],
      cari: ["school classroom Indonesia"] },
    { kunci: ["pemerintah", "kementerian", "menteri"],
      cari: ["Indonesian government building"] },
    { kunci: ["dpr", "parlemen"], cari: ["Indonesian parliament building"] },
    { kunci: ["polisi", "kepolisian"], cari: ["Indonesian police"] },
    { kunci: ["hukum", "pengadilan"], cari: ["courtroom law justice"] },
    { kunci: ["prabowo", "presiden"], cari: ["Indonesian president palace"] },

    // ── Transportasi ──
    { kunci: ["kereta", "kai", "mrt", "lrt"], cari: ["train railway Indonesia"] },
    { kunci: ["pesawat", "penerbangan", "bandara"],
      cari: ["airport airplane Indonesia"] },
    { kunci: ["jalan tol", "kendaraan"], cari: ["highway toll road Indonesia"] },
    { kunci: ["kapal", "pelabuhan"], cari: ["port ship Indonesia"] },

    // ── Pertanian & pangan ──
    { kunci: ["pertanian", "padi", "beras"], cari: ["rice field Indonesia"] },
    { kunci: ["pangan", "pangan"], cari: ["food market Indonesia"] },
    { kunci: ["ikan", "perikanan", "nelayan"], cari: ["fisherman boat Indonesia"] },

    // ── Bencana & cuaca ──
    { kunci: ["gempa", "tsunami"], cari: ["earthquake seismic"] },
    { kunci: ["banjir"], cari: ["flood Indonesia"] },
    { kunci: ["gunung meletus", "erupsi", "vulkanik"], cari: ["volcano eruption Indonesia"] },
    { kunci: ["cuaca", "hujan", "bmkg"], cari: ["weather rain clouds"] }
`;

// Sisipkan sebelum penutup daftar TOPIK
const penutup = "\n];\n\n/** Tentukan daftar kata kunci pencarian dari judul + isi berita. */";
if (s.includes(penutup)) {
    s = s.replace(penutup, tambahan + "\n];\n\n/** Tentukan daftar kata kunci pencarian dari judul + isi berita. */");
    console.log("  ✅ 30+ topik baru ditambahkan (keuangan, energi, kesehatan, transportasi, bencana)");
} else {
    console.log("  ⚠️  penutup TOPIK tidak ditemukan");
}

// ── 2. Perketat: cocok harus di NAMA BERKAS ──
const lamaSkor = s.indexOf("function skorCocok(");
const akhirSkor = s.indexOf("\n}", lamaSkor);

if (lamaSkor > 0 && akhirSkor > lamaSkor) {
    const skorBaru = `/**
 * Nilai kecocokan kandidat foto.
 *
 * ATURAN KETAT:
 *   1. Satu frasa dianggap COCOK hanya kalau SEMUA kata pentingnya muncul
 *      di NAMA BERKAS. Deskripsi hanya menambah nilai, tidak menentukan
 *      kelolosan -- tanpa aturan ini, deskripsi panjang membuat kata kunci
 *      apa pun "cocok" dan berita saham bisa dapat foto gunung.
 *   2. Frasa dianggap SANGAT cocok (nilai 2) kalau kata pentingnya muncul
 *      di nama berkas DAN di deskripsi.
 *
 * @returns {number} nilai kecocokan
 */
function skorCocok(judulBerkas, deskripsi, kataKunci) {
    const nama = String(judulBerkas || "").toLowerCase().replace(/[^a-z0-9\\s]/g, " ");
    const desk = String(deskripsi || "").toLowerCase().replace(/[^a-z0-9\\s]/g, " ");

    let nilai = 0;

    for (const frasa of kataKunci) {
        const kataPenting = frasa
            .toLowerCase()
            .split(/\\s+/)
            .filter((k) => k.length > 3 && !["video", "game", "computer", "technology", "digital"].includes(k));

        const dituntut = kataPenting.length > 0
            ? kataPenting
            : frasa.toLowerCase().split(/\\s+/).filter((k) => k.length > 3);

        if (dituntut.length === 0) continue;

        // WAJIB: semua kata penting ada di NAMA BERKAS
        const adaDiNama = dituntut.every((k) => nama.includes(k));
        if (!adaDiNama) continue;

        // Nilai tambah kalau juga disebut di deskripsi
        const adaDiDesk = dituntut.every((k) => desk.includes(k));
        nilai += adaDiDesk ? 2 : 1;
    }

    return nilai;
}`;

    s = s.slice(0, lamaSkor) + skorBaru + s.slice(akhirSkor + 2);
    console.log("  ✅ skorCocok(): kecocokan wajib di NAMA BERKAS");
} else {
    console.log("  ⚠️  fungsi skorCocok tidak ditemukan");
}

// ── 3. Naikkan ambang jadi 2 supaya hanya yang benar-benar cocok lolos ──
s = s.replace("{ maks = 3, minSkor = 1 }", "{ maks = 3, minSkor = 2 }");
console.log("  ✅ ambang kecocokan: 1 -> 2");

fs.writeFileSync(F, s, "utf8");
console.log("");
