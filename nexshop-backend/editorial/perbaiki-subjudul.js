/*
  PERBAIKI SUB-JUDUL: JANGAN SALIN KALIMAT PARAGRAF
  ═══════════════════════════════════════════════════════════════════════

  MASALAH YANG DITEMUKAN (dari pemeriksaan hasil nyata):

      <h2>Dilansir dari situs resmi Grab, fitur keselamatan Grab</h2>
      <p>Dilansir dari situs resmi Grab, fitur keselamatan Grab mencakup
         verifikasi identitas pengemudi, berbagi perjalanan, ...</p>

  Sub-judulnya adalah SALINAN dari awal paragraf. Pembaca melihat kalimat
  yang sama dua kali berturut-turut. Terukur: 392 pengulangan frasa dalam
  satu berita.

  AKAR MASALAH: sub-judul dibuat dengan mengambil kalimat pertama paragraf
  apa adanya.

  PERBAIKAN: sub-judul harus berupa FRASA BENDA (2-4 kata inti), bukan
  kalimat. Caranya:
    1. Buang kata sambung & kata kerja pelaporan
    2. Sisakan kata yang paling bermakna (kata benda)
    3. Ambil 2-4 kata, jadikan judul

  Contoh:
    "Dilansir dari situs resmi Grab, fitur keselamatan Grab mencakup..."
      -> "Fitur Keselamatan Grab"

    "Apple turut membagikan video teaser dengan konsep berbeda..."
      -> "Video Teaser Apple"

    "Kebutuhan air data center mencapai 29 juta liter per hari..."
      -> "Kebutuhan Air Data Center"

  Kalau tidak ada frasa yang layak, bagian itu ditulis TANPA sub-judul --
  lebih baik tanpa judul bagian daripada judul yang mengulang isi.
*/

const fs = require("fs");
const path = require("path");

const F = path.join(__dirname, "tulis-panjang2.js");
let s = fs.readFileSync(F, "utf8");

// ── Fungsi baru: bikin sub-judul dari frasa benda ──
const fungsiBaru = `
// ── KATA YANG DIBUANG SAAT MENYUSUN SUB-JUDUL ──────────────────────────
// Kata sambung, kata tunjuk, dan kata kerja pelaporan tidak boleh masuk
// sub-judul -- yang dicari adalah kata BENDA yang jadi pokok bahasan.
const BUANG_SUB = new Set([
    "yang", "dan", "atau", "untuk", "dari", "dengan", "pada", "di", "ke", "dalam",
    "ini", "itu", "tersebut", "adalah", "akan", "telah", "sudah", "juga", "serta",
    "kata", "ujar", "tutur", "sebut", "menurut", "dilansir", "melansir", "mengutip",
    "sementara", "namun", "tetapi", "karena", "sehingga", "jika", "bila", "agar",
    "mengatakan", "menyatakan", "menjelaskan", "menuturkan", "menyebutkan",
    "menerangkan", "menambahkan", "mengungkapkan", "menegaskan", "berkata",
    "bisa", "dapat", "harus", "wajib", "masih", "tetap", "lebih", "paling",
    "sebagai", "oleh", "secara", "saat", "ketika", "setelah", "sebelum",
    "banyak", "beberapa", "sejumlah", "para", "hal", "cara", "salah", "satu",
    "tidak", "belum", "bukan", "hanya", "saja", "pun", "lah", "nya",
    "a", "an", "the", "of", "to", "in", "on", "for", "and", "or", "is", "are"
]);

/**
 * Susun sub-judul berupa FRASA BENDA dari sebuah kalimat.
 * Mengembalikan null kalau tidak ada frasa yang layak -- supaya bagian
 * itu ditulis tanpa sub-judul, bukan dengan judul yang mengulang isi.
 */
function bikinSubJudul(kalimat) {
    if (!kalimat) return null;

    // Buang tanda baca & pecah jadi kata
    const kata = kalimat
        .replace(/[^a-zA-Z0-9\\s-]/g, " ")
        .split(/\\s+/)
        .filter(Boolean);

    // Sisakan kata bermakna: bukan kata buangan, minimal 4 huruf
    const bermakna = kata.filter((k) => {
        const l = k.toLowerCase();
        return !BUANG_SUB.has(l) && k.length >= 4;
    });

    if (bermakna.length < 2) return null;

    // Ambil 2-4 kata pertama yang bermakna
    const ambil = bermakna.slice(0, bermakna.length >= 4 ? 3 : 2);

    // Jangan pakai kata yang sama dua kali
    const unik = [];
    const terlihat = new Set();
    for (const k of ambil) {
        const l = k.toLowerCase();
        if (terlihat.has(l)) continue;
        terlihat.add(l);
        unik.push(k);
    }

    if (unik.length < 2) return null;

    // Jadikan huruf besar di awal tiap kata
    const judul = unik
        .map((k) => k.charAt(0).toUpperCase() + k.slice(1).toLowerCase())
        .join(" ");

    // Jangan terlalu pendek atau kepanjangan
    if (judul.length < 8 || judul.length > 42) return null;

    return judul;
}

/** Susun daftar bagian dari paragraf yang sudah ditulis ulang. */
function susunBagian(paragraf, fotoDaftar) {
    const bagian = [];
    if (paragraf.length === 0) return bagian;

    const sisa = paragraf.slice(1);
    const PER_KELOMPOK = Math.max(2, Math.ceil(sisa.length / Math.max(2, fotoDaftar.length + 1)));

    let noFoto = 0;
    for (let i = 0; i < sisa.length; i += PER_KELOMPOK) {
        const kelompok = sisa.slice(i, i + PER_KELOMPOK);
        if (kelompok.length === 0) continue;

        // Sub-judul = FRASA BENDA, bukan salinan kalimat
        const sub = bikinSubJudul(kelompok[0]);

        const isiBagian = { sub, paragraf: kelompok };

        if (noFoto < fotoDaftar.length) {
            const f = fotoDaftar[noFoto];
            isiBagian.foto = {
                src: f.url,
                alt: f.judul,
                caption: f.judul.replace(/\\.(jpg|jpeg|png|webp)$/i, "").replace(/_/g, " "),
                credit: \`\${f.kredit} / \${f.lisensi} (Wikimedia Commons)\`
            };
            noFoto++;
        }

        bagian.push(isiBagian);
    }

    return bagian;
}
`;

// Ganti fungsi susunBagian lama dengan yang baru
const awal = s.indexOf("/** Susun daftar bagian dari paragraf yang sudah ditulis ulang. */");
const akhir = s.indexOf("(async () => {", awal);

if (awal > 0 && akhir > awal) {
    s = s.slice(0, awal) + fungsiBaru.trim() + "\n\n" + s.slice(akhir);
    fs.writeFileSync(F, s, "utf8");
    console.log("  ✅ susunBagian(): sub-judul jadi frasa benda, bukan salinan kalimat");
    console.log("  ✅ bikinSubJudul(): fungsi baru ditambahkan");
} else {
    console.log("  ❌ gagal menemukan blok susunBagian");
}
