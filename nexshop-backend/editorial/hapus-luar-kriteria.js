/*
  HAPUS BERITA YANG TIDAK SESUAI ARAHAN
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "smua berita berkaitan dengan game terbaru, esportl mpl, ml teknologi,
     bikin berita juga tentang xinet"

  Kriteria yang ditetapkan pemilik toko hanya empat topik:
    game terbaru  ·  esports MPL/ML  ·  teknologi  ·  Xinet

  Berita berikut TIDAK masuk satu pun kriteria itu:

    Sepak bola (6 berita):
      - Rizky Ridho soal final FIFA ASEAN Cup
      - Selebrasi Presiden Prabowo di final
      - Indonesia juara FIFA ASEAN Cup
      - John Herdman soal ego pemain
      - Target Herdman 4 besar Asia
      - Herdman soal ranking FIFA Indonesia

    Bola voli (2 berita):
      - Psywar Vanja Bukilic lawan Megawati
      - Pemain Hyundai Hillstate soal Megawati

    Futsal (1 berita):
      - Pujian Hector Souto untuk Herdman

    Iklim (1 berita):
      - Alarm kematian El Nino

    Kedaluwarsa (1 berita):
      - Sistem pembersih udara Covid-19, diperkenalkan di KAI Expo 2022

  Sepak bola, voli, dan futsal adalah olahraga, bukan esports. Iklim dan
  kesehatan bukan teknologi. Berita 2022 sudah tidak relevan.

  Berita yang dihapus DISALIN dulu ke berkas JSON agar bisa dipulihkan.
*/

const fs = require("fs");
const path = require("path");
const lib = require("./lib-berita.js");

const HAPUS = [
    { id: 159, alasan: "Sepak bola, bukan esports -- di luar kriteria pemilik toko" },
    { id: 165, alasan: "Sepak bola, bukan esports -- di luar kriteria pemilik toko" },
    { id: 175, alasan: "Iklim, bukan teknologi -- di luar kriteria pemilik toko" },
    { id: 183, alasan: "Sepak bola, bukan esports -- di luar kriteria pemilik toko" },
    { id: 236, alasan: "Kedaluwarsa: diperkenalkan di KAI Expo 2022, sudah empat tahun lalu" },
    { id: 270, alasan: "Sepak bola, bukan esports -- di luar kriteria pemilik toko" },
    { id: 272, alasan: "Sepak bola, bukan esports -- di luar kriteria pemilik toko" },
    { id: 273, alasan: "Sepak bola, bukan esports -- di luar kriteria pemilik toko" },
    { id: 278, alasan: "Bola voli, bukan esports -- di luar kriteria pemilik toko" },
    { id: 280, alasan: "Futsal, bukan esports -- di luar kriteria pemilik toko" },
    { id: 281, alasan: "Bola voli, bukan esports -- di luar kriteria pemilik toko" }
];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ HAPUS ${HAPUS.length} BERITA DI LUAR KRITERIA ═══\n`);

    const ids = HAPUS.map((h) => h.id);
    const { data: akanDihapus } = await sb.from("news_articles").select("*").in("id", ids);

    // Gabungkan dengan berkas cadangan sebelumnya supaya semuanya terkumpul
    const cadangan = path.join(__dirname, "berita-dihapus.json");
    let lama = { berita: [], alasan: [] };
    try { lama = JSON.parse(fs.readFileSync(cadangan, "utf8")); } catch (e) {}

    fs.writeFileSync(cadangan, JSON.stringify({
        dibuat: new Date().toISOString(),
        alasan: [...(lama.alasan || []), ...HAPUS],
        berita: [...(lama.berita || []), ...(akanDihapus || [])]
    }, null, 2), "utf8");

    console.log(`  ✅ salinan ditambahkan ke berita-dihapus.json (total ${(lama.berita || []).length + (akanDihapus || []).length} berita)\n`);

    let berhasil = 0, gagal = 0;
    for (const h of HAPUS) {
        const b = (akanDihapus || []).find((x) => x.id === h.id);
        if (!b) { console.log(`    ⏭  id ${h.id} tidak ada`); continue; }

        await sb.from("news_sources").delete().eq("article_id", h.id);
        const { error } = await sb.from("news_articles").delete().eq("id", h.id);

        if (error) { gagal++; console.log(`    ❌ id ${h.id}  ${error.message.slice(0, 42)}`); }
        else {
            berhasil++;
            console.log(`    ✅ id ${h.id}  ${b.title.slice(0, 48)}`);
        }
    }

    // ── Verifikasi akhir ──
    const { count } = await sb.from("news_articles").select("*", { count: "exact", head: true });
    const { data: penulis } = await sb.from("news_articles").select("author");
    const hitung = {};
    (penulis || []).forEach((b) => { hitung[b.author || "(kosong)"] = (hitung[b.author || "(kosong)"] || 0) + 1; });

    const { data: adaFoto } = await sb.from("news_articles").select("id,image_url");
    const berfoto = (adaFoto || []).filter((b) => b.image_url && b.image_url.length > 10).length;

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     dihapus              : ${berhasil}`);
    console.log(`     gagal                : ${gagal}`);
    console.log(`     TOTAL berita tersisa : ${count}`);
    console.log(`     punya foto           : ${berfoto}`);
    console.log(`     tanpa foto           : ${count - berfoto}`);
    console.log(`\n     penulis:`);
    Object.entries(hitung).sort((a, b) => b[1] - a[1]).forEach(([n, c]) =>
        console.log(`       ${String(c).padStart(3)}  ${n}`));
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
