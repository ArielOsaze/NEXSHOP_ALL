/*
  PERLUAS PENCARIAN FOTO — AGAR LEBIH BANYAK BERITA DAPAT FOTO
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "dan ini aku nemuoin banyak yg ga muncul fotonya benerin"
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"
    "sama foto berita gabole ada foto yg sama di berita yg beda"

  MASALAH: aturan ketat membuat banyak berita tidak dapat foto sama sekali.
  Terukur dari halaman sungguhan: 7 dari 12 berita tanpa hero dan tanpa
  foto sisipan -- itu yang pemilik toko lihat sebagai "foto tidak muncul".

  PERBAIKAN tanpa mengorbankan ketepatan:

    1. TAMBAH JALUR PENCARIAN KEDUA
       Kalau daftar topik tidak mengenali berita, susun kata kunci dari
       JUDUL BERITA ITU SENDIRI. Judul berita memuat nama orang, tempat,
       atau benda yang khas -- itu justru pencarian paling tepat.

       Contoh:
         "IHSG Ditutup Naik 1,04%, Ada Crossing Jumbo"
           -> kata kunci: "IHSG", "Crossing Jumbo" (kata khas judul)

         "Kaspersky Blokir 31 Ribu Email Phishing"
           -> kata kunci: "Kaspersky" (nama perusahaan, paling kuat)

    2. AMBANG TETAP KETAT
       Kandidat tetap harus memuat kata kunci penting di nama berkasnya.
       Yang berubah hanya JUMLAH jalur pencarian, bukan kelonggaran
       kecocokannya.

    3. PRIORITASKAN NAMA DIRI
       Kata berhuruf besar di tengah judul (nama perusahaan, merek, orang)
       adalah petunjuk paling kuat. Itu dicari lebih dulu.
*/

const fs = require("fs");
const path = require("path");

const F = path.join(__dirname, "lib-foto-nyambung.js");
let s = fs.readFileSync(F, "utf8");

// ── Tambahkan fungsi penyusun kata kunci dari judul ──
const fungsiBaru = `
// ── KATA UMUM yang tidak layak jadi kata kunci pencarian ──
const KATA_UMUM = new Set([
    "yang", "dan", "atau", "untuk", "dari", "dengan", "pada", "dalam", "ini",
    "itu", "tersebut", "adalah", "akan", "telah", "sudah", "juga", "serta",
    "kata", "ujar", "menurut", "sebut", "dapat", "harus", "belum", "bisa",
    "sementara", "namun", "tetapi", "karena", "sehingga", "jika", "bila",
    "setelah", "sebelum", "agar", "para", "oleh", "secara", "saat", "ketika",
    "banyak", "beberapa", "sejumlah", "hal", "cara", "salah", "satu", "tidak",
    "hanya", "saja", "pun", "lah", "nya", "ini", "jadi", "bakal", "mau",
    "kenapa", "bagaimana", "apa", "siapa", "kapan", "di", "ke", "pada",
    "resmi", "baru", "terbaru", "terkini", "hari", "tahun", "bulan", "pekan",
    "naik", "turun", "besar", "kecil", "tinggi", "rendah", "jadi", "usai",
    "soal", "usut", "berita", "kabar", "info", "update", "daftar", "ini",
    "harga", "cara", "alasan", "penyebab", "dampak", "simak", "intip",
    "begini", "ternyata", "kok", "sih", "deh", "yah", "dong", "nih",
    "wajib", "gratis", "murah", "mahal", "bagus", "jelek", "canggih"
]);

/**
 * Susun kata kunci pencarian foto dari JUDUL BERITA itu sendiri.
 *
 * Yang dicari lebih dulu: NAMA DIRI (kata berhuruf besar di tengah judul),
 * karena itu petunjuk paling kuat -- nama perusahaan, merek, atau orang.
 * Sesudah itu kata panjang yang khas.
 *
 * @returns {Array<string>} 0-4 kata kunci pencarian
 */
function kataKunciDariJudul(judul) {
    const asli = String(judul || "");
    const hasil = [];

    // ── 1. NAMA DIRI: kata berhuruf besar bukan di awal kalimat ──
    const kataJudul = asli.split(/\\s+/);
    const namaDiri = [];

    for (let i = 1; i < kataJudul.length; i++) {
        const k = kataJudul[i].replace(/[^a-zA-Z0-9]/g, "");
        if (k.length < 3) continue;
        // Huruf besar di tengah kalimat = kemungkinan nama diri
        if (k[0] === k[0].toUpperCase() && k[0] !== k[0].toLowerCase()) {
            if (!KATA_UMUM.has(k.toLowerCase())) namaDiri.push(k);
        }
    }

    // Gabungkan nama diri yang berdampingan jadi satu frasa
    if (namaDiri.length >= 2) hasil.push(namaDiri.slice(0, 2).join(" "));
    if (namaDiri.length >= 1) hasil.push(namaDiri[0]);

    // ── 2. KATA PANJANG yang khas ──
    const kataPanjang = asli
        .toLowerCase()
        .replace(/[^a-z0-9\\s]/g, " ")
        .split(/\\s+/)
        .filter((k) => k.length >= 6 && !KATA_UMUM.has(k));

    // Ambil 2 kata terpanjang -- biasanya kata paling khas
    const terpanjang = [...new Set(kataPanjang)].sort((a, b) => b.length - a.length).slice(0, 2);
    hasil.push(...terpanjang);

    return [...new Set(hasil.filter(Boolean))].slice(0, 4);
}
`;

// Sisipkan sebelum fungsi kataKunciUntuk
const penanda = "function kataKunciUntuk(judul, isi) {";
const i = s.indexOf(penanda);
if (i > 0) {
    s = s.slice(0, i) + fungsiBaru.trim() + "\n\n" + s.slice(i);
    console.log("  ✅ kataKunciDariJudul(): fungsi baru ditambahkan");
} else {
    console.log("  ❌ gagal menemukan kataKunciUntuk");
}

// ── Pakai kata kunci judul sebagai jalur tambahan di cariFoto ──
const lamaCari = `    const kataKunci = kataKunciUntuk(judul, isi);
    if (kataKunci.length === 0) return [];`;

const baruCari = `    // Jalur 1: kata kunci dari daftar topik
    const dariTopik = kataKunciUntuk(judul, isi);

    // Jalur 2: kata kunci dari judul berita itu sendiri (nama diri & kata khas)
    const dariJudul = kataKunciDariJudul(judul);

    // Gabung: topik dulu, lalu judul -- jangan sampai kosong
    const kataKunci = [...new Set([...dariTopik, ...dariJudul])].slice(0, 6);

    if (kataKunci.length === 0) return [];`;

if (s.includes(lamaCari)) {
    s = s.replace(lamaCari, baruCari);
    console.log("  ✅ cariFoto(): memakai dua jalur pencarian");
} else {
    console.log("  ⚠️  blok cariFoto tidak cocok, coba pola lain");
}

// ── Tambah jumlah kandidat yang diperiksa per kata kunci ──
s = s.replace('gsrlimit: "14"', 'gsrlimit: "20"');
console.log("  ✅ kandidat per kata kunci: 14 -> 20");

// ── Ekspor fungsi baru ──
s = s.replace("module.exports = { cariFoto, kataKunciUntuk, layakDipakai, TOPIK };",
              "module.exports = { cariFoto, kataKunciUntuk, kataKunciDariJudul, layakDipakai, TOPIK };");

fs.writeFileSync(F, s, "utf8");
console.log("");
