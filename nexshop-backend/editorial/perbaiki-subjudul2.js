/*
  PERBAIKAN KEDUA: SUB-JUDUL TIDAK BOLEH MENGULANG PEMBUKA PARAGRAF
  ═══════════════════════════════════════════════════════════════════════

  PERCOBAAN PERTAMA masih mengulang. Terukur:

      <h2>Vikram Sinha President</h2>
      <p>Vikram Sinha, President Director & Chief Executive Officer ...

  Sub-judul diambil dari awal paragraf, jadi selalu ada pengulangan.
  Terukur: 431 pengulangan frasa dalam satu berita.

  PERBAIKAN:
    1. Sub-judul diambil dari paragraf TERAKHIR kelompok, bukan yang
       pertama -- supaya tidak bertabrakan dengan pembuka bagian.
    2. Sesudah disusun, sub-judul DIPERIKSA: kalau kata-katanya muncul di
       10 kata pertama paragraf pembuka, sub-judul itu DIBUANG.
    3. Bagian tanpa sub-judul yang layak ditulis polos -- lebih baik
       begitu daripada judul yang mengulang isi.
*/

const fs = require("fs");
const path = require("path");

const F = path.join(__dirname, "tulis-panjang2.js");
let s = fs.readFileSync(F, "utf8");

// Ganti bikinSubJudul dengan versi yang menerima paragraf pembuka
const lama = s.indexOf("function bikinSubJudul(kalimat) {");
const akhirLama = s.indexOf("/** Susun daftar bagian dari paragraf yang sudah ditulis ulang. */");

if (lama < 0 || akhirLama < 0) {
    console.log("  ❌ gagal menemukan blok bikinSubJudul");
    process.exit(1);
}

const baru = `/**
 * Susun sub-judul berupa FRASA BENDA dari sebuah kalimat.
 *
 * @param {string} kalimat      -- sumber frasa (pakai paragraf TERAKHIR kelompok)
 * @param {string} pembuka      -- paragraf PEMBUKA kelompok, untuk dicek pengulangan
 * @returns {string|null}       -- null kalau tidak ada frasa yang layak
 */
function bikinSubJudul(kalimat, pembuka) {
    if (!kalimat) return null;

    const kata = kalimat
        .replace(/[^a-zA-Z0-9\\s-]/g, " ")
        .split(/\\s+/)
        .filter(Boolean);

    const bermakna = kata.filter((k) => {
        const l = k.toLowerCase();
        return !BUANG_SUB.has(l) && k.length >= 4;
    });

    if (bermakna.length < 2) return null;

    const ambil = bermakna.slice(0, bermakna.length >= 4 ? 3 : 2);

    const unik = [];
    const terlihat = new Set();
    for (const k of ambil) {
        const l = k.toLowerCase();
        if (terlihat.has(l)) continue;
        terlihat.add(l);
        unik.push(k);
    }

    if (unik.length < 2) return null;

    const judul = unik
        .map((k) => k.charAt(0).toUpperCase() + k.slice(1).toLowerCase())
        .join(" ");

    if (judul.length < 8 || judul.length > 42) return null;

    // ── PERIKSA PENGULANGAN ──
    // Kalau kata-kata sub-judul muncul di 12 kata pertama paragraf
    // pembuka, judul itu akan terbaca sebagai pengulangan. Buang.
    if (pembuka) {
        const awalPembuka = pembuka
            .toLowerCase()
            .replace(/[^a-z0-9\\s]/g, " ")
            .split(/\\s+/)
            .filter(Boolean)
            .slice(0, 12)
            .join(" ");

        const kataJudul = judul.toLowerCase().split(/\\s+/);
        const cocok = kataJudul.filter((k) => awalPembuka.includes(k)).length;

        // Kalau separuh atau lebih kata judul ada di pembuka -> buang
        if (cocok >= Math.ceil(kataJudul.length / 2)) return null;
    }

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

        // Sub-judul diambil dari paragraf TERAKHIR kelompok, supaya tidak
        // bertabrakan dengan pembuka bagian.
        const sumberJudul = kelompok[kelompok.length - 1];
        const sub = bikinSubJudul(sumberJudul, kelompok[0]);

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

s = s.slice(0, lama) + baru + s.slice(akhirLama + "/** Susun daftar bagian dari paragraf yang sudah ditulis ulang. */".length + 1);
fs.writeFileSync(F, s, "utf8");
console.log("  ✅ bikinSubJudul(): sumber dari paragraf terakhir + periksa pengulangan");
console.log("  ✅ susunBagian(): memakai kedua perbaikan");

// ── Buang padanan "menjadi" yang salah ──
const FT = path.join(__dirname, "lib-tulis-ulang3.js");
let t = fs.readFileSync(FT, "utf8");
const sebelum = t.length;
t = t.replace('"menjadi": ["berubah menjadi", "beralih menjadi"],', '');
if (t.length < sebelum) console.log("  ✅ padanan 'menjadi' yang salah dibuang");
fs.writeFileSync(FT, t, "utf8");
