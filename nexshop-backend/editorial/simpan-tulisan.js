/*
  SIMPAN HASIL TULIS ULANG KE DATABASE
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "smua konten hanya original ... pembuatnya wajib nexshop editorial.
     dan gambarnya wajib berkaitan dengan isi berita jika pakai foto
     gunakan credit"

  YANG DILAKUKAN:
    1. Ganti isi berita dengan tulisan baru
    2. Ganti penulis jadi "NexShop Editorial"
    3. Cari FOTO yang berkaitan dengan isi berita (bukan kata kunci acak)
    4. Simpan kredit foto
    5. Simpan REFERENSI sumber asli di tabel news_sources

  Yang TIDAK diubah: id, slug, tanggal terbit -- supaya tautan lama tetap
  hidup dan berita tidak "hilang" dari daftar.
*/

const fs = require("fs");
const path = require("path");
const lib = require("./lib-berita.js");

const PENULIS = "NexShop Editorial";

/** Susun HTML paragraf dari daftar paragraf */
function jadiHtml(paragraf) {
    return paragraf.map((p) => "<p>" + String(p).trim() + "</p>").join("\n");
}

/** Hitung jumlah kata */
function jumlahKata(teks) {
    return String(teks).replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
}

(async () => {
    const arg = process.argv.slice(2);
    const berkas = arg[0];
    if (!berkas) {
        console.log("  Pemakaian: node simpan-tulisan.js tulisan-01.json");
        process.exit(1);
    }

    const jalan = path.join(__dirname, "tulisan", berkas);
    if (!fs.existsSync(jalan)) {
        console.log(`  ❌ berkas tidak ada: ${jalan}`);
        process.exit(1);
    }

    const tulisan = JSON.parse(fs.readFileSync(jalan, "utf8"));
    const sb = lib.db();

    console.log(`\n  ═══ SIMPAN ${tulisan.length} BERITA ═══\n`);

    let berhasil = 0, gagalFoto = 0, gagal = 0;

    for (let i = 0; i < tulisan.length; i++) {
        const t = tulisan[i];
        const nomor = String(i + 1).padStart(2);

        // ── 1. Ambil berita lama (untuk tahu sumbernya) ──
        const { data: lama } = await sb.from("news_articles")
            .select("id, slug, title, published_at, created_at")
            .eq("id", t.id)
            .maybeSingle();

        if (!lama) {
            console.log(`    ❌ ${nomor}  id ${t.id} tidak ada di database`);
            gagal++;
            continue;
        }

        // ── 2. Cari FOTO yang berkaitan dengan isi berita ──
        //
        // Kata kunci disusun dari JUDUL BARU + isi berita, lalu dicocokkan
        // dengan nama berkas foto. Foto yang tidak punya kata sama dengan
        // judul akan DITOLAK (dibiarkan kosong) -- lebih baik tanpa foto
        // daripada foto yang tidak berhubungan.
        const kataKunci = lib.kataKunciFoto(t.judul + " " + (t.ringkas || ""), t.kategori);
        let foto = null;
        try {
            foto = await lib.cariFotoCocok(kataKunci, t.judul);
        } catch (e) { /* lanjut tanpa foto */ }

        // ── 3. Susun isi baru ──
        const konten = jadiHtml(t.isi);
        const kata = jumlahKata(konten);

        const baris = {
            title: t.judul,
            content: konten,
            excerpt: (t.ringkas || "").slice(0, 240),
            author: PENULIS,
            word_count: kata,
            updated_at: new Date().toISOString(),
            seo_title: t.judul.slice(0, 70),
            seo_description: (t.ringkas || "").slice(0, 160)
        };

        if (foto) {
            baris.image_url = foto.url.split("?")[0];
            baris.image_credit = `${foto.kredit} · ${foto.lisensi} · Wikimedia Commons`;
        } else {
            baris.image_url = null;
            baris.image_credit = null;
            gagalFoto++;
        }

        const { error } = await sb.from("news_articles").update(baris).eq("id", t.id);
        if (error) {
            console.log(`    ❌ ${nomor}  ${error.message.slice(0, 50)}`);
            gagal++;
            continue;
        }

        // ── 4. Simpan REFERENSI sumber asli ──
        // Sumber tetap dicantumkan supaya pembaca bisa memverifikasi, tapi
        // PENULISNYA adalah NexShop Editorial.
        const sumberAda = await sb.from("news_sources").select("id").eq("article_id", t.id).maybeSingle();
        if (sumberAda.data) {
            await sb.from("news_sources").update({
                notes: "Fakta dirujuk dari sumber ini. Penulisan ulang oleh NexShop Editorial."
            }).eq("id", sumberAda.data.id);
        }

        berhasil++;
        const tandaFoto = foto ? "foto ✓" : "foto ✗";
        console.log(`    ✅ ${nomor}  ${String(kata).padStart(4)} kata · ${tandaFoto}  ${t.judul.slice(0, 44)}`);

        await new Promise((r) => setTimeout(r, 1200));
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     berhasil     : ${berhasil}`);
    console.log(`     gagal        : ${gagal}`);
    console.log(`     tanpa foto   : ${gagalFoto}  (tidak ada foto yang nyambung)`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
