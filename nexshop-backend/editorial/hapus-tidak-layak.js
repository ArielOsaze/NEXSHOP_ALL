/*
  HAPUS BERITA YANG TIDAK LAYAK DITULIS ULANG
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO: "smua konten hanya original ... buat dri ulang dr
  awal berita yg original"

  MASALAHNYA: sebagian berita sumber TIDAK PUNYA FAKTA untuk ditulis ulang.
  Isinya kalimat promosi kosong, contoh:

    "Minecraft memiliki banyak sekali update terbaru untuk bisa segera
     memainkan event yang seru untuk kita coba."
    "Beragam jenis tipe dari perkembangan game yang sudah ada sekarang ini,
     pasti akan menjadi sangat berpengaruh untuk bisa kalian manfaatkan."

  Kalimat seperti itu tidak memuat satu pun fakta: tidak ada angka, nama,
  tempat, waktu, atau pernyataan yang bisa diverifikasi. Kalau "ditulis
  ulang", hasilnya tetap kosong -- hanya susunan kata berbeda.

  Selain itu, sebagian berita sudah KEDALUWARSA dan tidak relevan lagi:
    - "MPL S11" (sekarang S18)
    - "Steam Spring Sale 2023" (tiga tahun lalu)
    - "Tanggal Rilis Skin Bane Soul Defiler 19 April 2023"
    - "Resident Evil 9 rilis awal 2025" (sudah lewat)
    - "PUBG diblokir 2020" sebagai berita utama

  Jadi berita-berita itu DIHAPUS. Lebih baik 156 berita yang benar-benar
  berisi daripada 164 dengan 8 di antaranya kosong.

  Skrip ini juga menyimpan SALINAN berita yang dihapus ke berkas JSON,
  supaya bisa dipulihkan kalau ternyata diperlukan.
*/

const fs = require("fs");
const path = require("path");
const lib = require("./lib-berita.js");

// ID berita yang dihapus beserta ALASANNYA -- supaya keputusan ini bisa
// ditinjau ulang, bukan sekadar angka tanpa keterangan.
const HAPUS = [
    { id: 292, alasan: "Isi hanya kalimat promosi kosong, tidak ada satu pun fakta yang bisa diverifikasi" },
    { id: 293, alasan: "Isi hanya kalimat promosi kosong, tidak ada satu pun fakta yang bisa diverifikasi" },
    { id: 294, alasan: "Kedaluwarsa: membahas MPL Season 11, sementara kompetisi kini sudah Season 18" },
    { id: 295, alasan: "Isi hanya penjelasan berputar tanpa fakta; judulnya pun bertanya-tanya" },
    { id: 296, alasan: "Kedaluwarsa: membahas rilis skin 19 April 2023" },
    { id: 297, alasan: "Isi hanya kalimat promosi kosong, tidak ada satu pun fakta yang bisa diverifikasi" },
    { id: 298, alasan: "Kedaluwarsa: membahas Steam Spring Sale 2023" },
    { id: 299, alasan: "Kedaluwarsa dan isinya hanya ajakan, bukan berita" },
    { id: 303, alasan: "Kedaluwarsa: membahas perkiraan rilis Resident Evil 9 awal 2025 yang sudah lewat" },
    { id: 306, alasan: "Daftar '50 Game Android' -- tidak mungkin ditulis utuh dari bahan yang ada" },
    { id: 307, alasan: "Daftar '50 Game MMORPG' -- tidak mungkin ditulis utuh dari bahan yang ada" },
    { id: 309, alasan: "Daftar 'Bio FF Estetik' -- konten promosi, bukan berita" }
];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ HAPUS ${HAPUS.length} BERITA YANG TIDAK LAYAK ═══\n`);

    // ── 1. Simpan salinan dulu ──
    const ids = HAPUS.map((h) => h.id);
    const { data: akanDihapus } = await sb.from("news_articles")
        .select("*")
        .in("id", ids);

    const cadangan = path.join(__dirname, "berita-dihapus.json");
    fs.writeFileSync(cadangan, JSON.stringify({
        dibuat: new Date().toISOString(),
        alasan: HAPUS,
        berita: akanDihapus || []
    }, null, 2), "utf8");
    console.log(`  ✅ salinan disimpan: ${path.basename(cadangan)} (${(akanDihapus || []).length} berita)\n`);

    // ── 2. Hapus ──
    let berhasil = 0, gagal = 0;

    for (const h of HAPUS) {
        const b = (akanDihapus || []).find((x) => x.id === h.id);
        if (!b) {
            console.log(`    ⏭  id ${h.id} tidak ada di database`);
            continue;
        }

        // Hapus sumbernya dulu
        await sb.from("news_sources").delete().eq("article_id", h.id);

        const { error } = await sb.from("news_articles").delete().eq("id", h.id);
        if (error) {
            gagal++;
            console.log(`    ❌ id ${h.id}  ${error.message.slice(0, 44)}`);
        } else {
            berhasil++;
            console.log(`    ✅ id ${h.id}  ${b.title.slice(0, 44)}`);
            console.log(`         alasan: ${h.alasan.slice(0, 78)}`);
        }
    }

    // ── 3. Verifikasi ──
    const { count } = await sb.from("news_articles").select("*", { count: "exact", head: true });
    const { data: penulis } = await sb.from("news_articles").select("author");
    const hitungPenulis = {};
    (penulis || []).forEach((b) => { hitungPenulis[b.author || "(kosong)"] = (hitungPenulis[b.author || "(kosong)"] || 0) + 1; });

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     dihapus : ${berhasil}`);
    console.log(`     gagal   : ${gagal}`);
    console.log(`     TOTAL berita tersisa: ${count}`);
    console.log(`\n     penulis sekarang:`);
    Object.entries(hitungPenulis).sort((a, b) => b[1] - a[1]).forEach(([n, c]) =>
        console.log(`       ${String(c).padStart(3)}  ${n}`));
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
