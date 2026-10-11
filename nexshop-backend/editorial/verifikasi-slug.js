/*
  VERIFIKASI AKHIR SLUG — apakah semua berita bisa dibuka?
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "kok di berita banyak yg kek gini"  (gambar "Artikel Tidak Ditemukan")

  CARA KERJA:
    API mencari artikel dengan:
      .eq("slug", sanitizeSlug(slug_dari_URL))

    sanitizeSlug mengubah: huruf kecil, hanya [a-z0-9-], gabung strip
    berulang jadi satu, buang strip di ujung, potong 100 karakter.

    Jadi syarat PASTI bisa dibuka: slug yang TERSIMPAN harus SUDAH sama
    dengan hasil sanitizeSlug itu sendiri. Kalau sama, permintaan URL apa
    pun yang memakai slug itu akan menemukannya.

  PEMAKAIAN
    node verifikasi-slug.js
*/

const L = require("./lib-berita.js");

// Salinan PERSIS dari sanitizeSlug() di controllers/newsArticleController.js
function bentukApi(value) {
    return String(value || "")
        .toLowerCase()
        .replace(/[^a-z0-9\-]/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 100);
}

(async () => {
    console.log(`\n  ═══ VERIFIKASI SLUG ═══\n`);

    const sb = L.db();
    const { data: a, error } = await sb.from("news_articles").select("id,title,slug");
    if (error) { console.log("  ❌ " + error.message); return; }

    const rusak = [];
    const peta = {};
    const kembar = [];

    for (const x of a || []) {
        const s = String(x.slug || "");
        if (s !== bentukApi(s)) rusak.push(x);
        if (peta[s]) kembar.push([peta[s], x.id, s]);
        else peta[s] = x.id;
    }

    console.log(`  total berita    : ${(a || []).length}`);
    console.log(`  slug TIDAK cocok: ${rusak.length}  ${rusak.length === 0 ? "✅" : "❌"}`);
    console.log(`  slug kembar     : ${kembar.length}  ${kembar.length === 0 ? "✅" : "❌"}`);
    console.log(`  slug kosong     : ${(a || []).filter((x) => !String(x.slug || "").trim()).length}`);
    console.log("");

    if (rusak.length) {
        console.log("  ── yang tidak cocok ──");
        rusak.slice(0, 20).forEach((x) => {
            console.log(`    [${x.id}] ${String(x.title || "").slice(0, 44)}`);
            console.log(`         sekarang : ${String(x.slug || "").slice(0, 60)}`);
            console.log(`         harusnya : ${bentukApi(x.slug).slice(0, 60)}`);
        });
    }

    if (kembar.length) {
        console.log("  ── yang kembar ──");
        kembar.slice(0, 10).forEach(([id1, id2, s]) => console.log(`    [${id1}] & [${id2}] ${s.slice(0, 60)}`));
    }

    if (!rusak.length && !kembar.length) {
        console.log("  ✅ SEMUA SLUG SEHAT — setiap berita bisa dibuka.\n");
    }
})().catch((e) => console.log("  ❌ " + e.message));
