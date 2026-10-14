/*
  EKSPOR BERITA YANG PERLU DITULIS ULANG
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "smua konten hanya original ... buat dri ulang dr awal berita yg
     original pembuatnya wajib nexshop editorial"

  KENAPA
    180 dari 466 berita terbukti memuat kalimat yang sama persis dengan
    artikel sumbernya (diukur n-gram 8 kata, rata-rata kemiripan 42,8%).
    Berkas ini mengumpulkan bahan penulisan ulangnya: fakta dari isi yang
    sekarang + foto yang sudah dipakai + tautan sumbernya, supaya penulis
    bisa menulis ulang dari nol tanpa perlu membuka sumber lagi.

  PEMAKAIAN (di server)
    node editorial/ekspor-tulis-ulang.js
*/

const fs = require("fs");
const path = require("path");
const sb = require("../config/db");

(async () => {
    const ukur = JSON.parse(fs.readFileSync(path.resolve(__dirname, "hasil-kemiripan.json"), "utf8"));
    const daftar = ukur.hasil.filter((x) => x.persen >= 8).map((x) => ({ id: x.id, persen: x.persen }));
    console.log(`\n  ═══ EKSPOR BERITA UNTUK DITULIS ULANG (${daftar.length}) ═══\n`);

    const ids = daftar.map((x) => x.id);
    const persenDari = Object.fromEntries(daftar.map((x) => [x.id, x.persen]));

    const keluar = [];
    // Ambil bertahap supaya tidak kena batas panjang permintaan
    for (let i = 0; i < ids.length; i += 60) {
        const potongan = ids.slice(i, i + 60);
        const { data, error } = await sb
            .from("news_articles")
            .select("id,title,slug,content,excerpt,category,image_url,image_alt,image_credit,image_source_url,word_count,published_at")
            .in("id", potongan);
        if (error) { console.log("  ❌ " + error.message); return; }
        (data || []).forEach((a) => {
            keluar.push({
                id: a.id,
                kemiripanSekarang: persenDari[a.id],
                judulLama: a.title,
                slug: a.slug,
                kategori: a.category,
                foto: a.image_url,
                fotoKredit: a.image_credit,
                tautanSumber: a.image_source_url,
                faktaDariIsiSekarang: String(a.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
                diterbitkan: a.published_at
            });
        });
        await new Promise((r) => setTimeout(r, 200));
    }

    const berkas = path.resolve(__dirname, "tulis-ulang.json");
    fs.writeFileSync(berkas, JSON.stringify(keluar, null, 2));

    const kosong = keluar.filter((x) => !x.faktaDariIsiSekarang || x.faktaDariIsiSekarang.length < 200).length;
    console.log(`    berita terkumpul     : ${keluar.length}`);
    console.log(`    isi terlalu pendek   : ${kosong}`);
    console.log(`    rata-rata panjang isi: ${Math.round(keluar.reduce((s, x) => s + x.faktaDariIsiSekarang.length, 0) / keluar.length)} karakter`);
    console.log(`    📄 ${berkas}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
