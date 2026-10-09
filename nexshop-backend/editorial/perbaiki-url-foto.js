/*
  PERBAIKI URL FOTO YANG MEMBUAT GAMBAR TIDAK MUNCUL
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "dan ini aku nemuoin banyak yg ga muncul fotonya benerin"

  AKAR MASALAH YANG DITEMUKAN (terukur):

    93 foto utama + 234 foto di dalam isi memakai URL yang memuat parameter
    pelacak, contoh:

      https://upload.wikimedia.org/.../1280px-Gedung.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo

    URL seperti itu TERBUKTI GAGAL DIMUAT oleh server gambar. Sudah pernah
    terjadi sebelumnya dan dicatat: "URL wajib TANPA parameter ?utm_source=".
    Itulah sebabnya pemilik toko melihat BANYAK foto tidak muncul.

  PERBAIKAN:
    Buang SELURUH parameter setelah tanda tanya dari URL foto, baik pada
    kolom image_url maupun pada setiap <img> di dalam isi berita.
*/

const fs = require("fs");
const path = require("path");
const lib = require("./lib-berita.js");

/** Buang parameter pelacak dari sebuah URL. */
function bersihkanUrl(url) {
    if (!url) return url;
    return String(url).split("?")[0];
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ PERBAIKI URL FOTO ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,image_url,image_source_url,content")
        .order("id");

    console.log(`  berita diperiksa: ${(semua || []).length}\n`);

    // ── Cadangan ──
    const cadangan = path.join(__dirname, "cadangan-url-foto.json");
    fs.writeFileSync(cadangan, JSON.stringify({
        dibuat: new Date().toISOString(),
        berita: (semua || []).map((b) => ({ id: b.id, image_url: b.image_url }))
    }, null, 2), "utf8");

    let urlUtamaDiperbaiki = 0, urlIsiDiperbaiki = 0, beritaDiubah = 0;

    for (const b of semua || []) {
        let berubah = false;
        const perubahan = {};

        // ── 1. Foto utama ──
        if (b.image_url && b.image_url.includes("?")) {
            perubahan.image_url = bersihkanUrl(b.image_url);
            urlUtamaDiperbaiki++;
            berubah = true;
        }

        // ── 2. Tautan halaman sumber foto ──
        if (b.image_source_url && b.image_source_url.includes("?")) {
            perubahan.image_source_url = bersihkanUrl(b.image_source_url);
            berubah = true;
        }

        // ── 3. Foto di dalam isi ──
        if (b.content && b.content.includes("?")) {
            let jumlah = 0;
            const htmlBaru = String(b.content).replace(
                /(<img[^>]+src=")([^"]+)([^>]*>)/g,
                (m, depan, url, ekor) => {
                    if (!url.includes("?")) return m;
                    jumlah++;
                    return depan + bersihkanUrl(url) + ekor;
                }
            );

            if (jumlah > 0) {
                perubahan.content = htmlBaru;
                urlIsiDiperbaiki += jumlah;
                berubah = true;
            }
        }

        if (berubah) {
            const { error } = await sb.from("news_articles").update({
                ...perubahan,
                updated_at: new Date().toISOString()
            }).eq("id", b.id);

            if (error) {
                console.log(`  ❌ [${b.id}] ${error.message.slice(0, 50)}`);
            } else {
                beritaDiubah++;
                if (beritaDiubah <= 6) {
                    console.log(`  ✅ [${b.id}] ${b.title.slice(0, 48)}`);
                    if (perubahan.image_url) console.log(`       foto utama dibersihkan`);
                    if (perubahan.content) console.log(`       foto isi dibersihkan`);
                }
            }
        }
    }

    // ── Verifikasi ──
    const { data: akhir } = await sb.from("news_articles").select("id,image_url,content");
    let sisaUtama = 0, sisaIsi = 0;

    (akhir || []).forEach((b) => {
        if (b.image_url && b.image_url.includes("?")) sisaUtama++;
        const m = String(b.content || "").match(/<img[^>]+src="[^"]*\?[^"]*"/g);
        if (m) sisaIsi += m.length;
    });

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     foto utama diperbaiki : ${urlUtamaDiperbaiki}`);
    console.log(`     foto isi diperbaiki   : ${urlIsiDiperbaiki}`);
    console.log(`     berita diubah         : ${beritaDiubah}`);
    console.log(`\n     sisa foto utama berparameter : ${sisaUtama}  (harus 0)`);
    console.log(`     sisa foto isi berparameter   : ${sisaIsi}  (harus 0)`);
    console.log(`\n     cadangan: ${path.basename(cadangan)}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
