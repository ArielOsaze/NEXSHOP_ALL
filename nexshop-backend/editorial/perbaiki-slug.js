/*
  PERBAIKI SLUG YANG TIDAK COCOK DENGAN API
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "kok di berita banyak yg kek gini"  (dengan gambar "Artikel Tidak Ditemukan")

  MASALAH YANG DITEMUKAN:
    Banyak berita tidak bisa dibuka -- halamannya menampilkan
    "Artikel Tidak Ditemukan".

    SEBABNYA ada di dua tempat yang TIDAK SEPAKAT:

    1. editorial/lib-berita.js -> slugDari()
         .replace(/\s+/g, "-")
       Judul clickbait "Coach Ady ... - Wajib Tahu" punya pola " - "
       (spasi-strip-spasi). Fungsi ini mengubah TIAP spasi jadi strip,
       jadi " - " berubah menjadi "---" (TIGA strip).

    2. controllers/newsArticleController.js -> sanitizeSlug()
         .replace(/-+/g, "-")
       Fungsi ini MENGGABUNG strip berulang jadi SATU.
       Jadi saat mencari "---" ia mencari "-" -- TIDAK PERNAH COCOK.

    Akibatnya: 69 dari 466 berita tidak bisa dibuka.

  PERBAIKAN (dua-duanya):
    A. slugDari() di lib-berita.js -- gabungkan strip berulang jadi satu
       dan buang strip di ujung, supaya slug yang BARU dibuat selalu cocok
       dengan apa yang dicari API.
    B. Semua slug LAMA yang memuat "---" diperbaiki di basis data supaya
       sama dengan bentuk yang dicari API.

  PENGAMAN:
    Kalau setelah digabung ada dua slug yang jadi SAMA (tabrakan), yang
    kedua diberi akhiran angka supaya tetap unik.

  PEMAKAIAN
    node perbaiki-slug.js periksa    # lihat saja
    node perbaiki-slug.js perbaiki   # jalankan
*/

const L = require("./lib-berita.js");

const MODE = process.argv[2] || "periksa";

// Bentuk slug yang DICARI API (salinan persis dari sanitizeSlug di
// controllers/newsArticleController.js) -- ini yang jadi acuan.
function bentukApi(value) {
    return String(value || "")
        .toLowerCase()
        .replace(/[^a-z0-9\-]/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 100);
}

(async () => {
    console.log(`\n  ═══ PERBAIKI SLUG (mode: ${MODE}) ═══\n`);

    const sb = L.db();
    const { data: a, error } = await sb.from("news_articles").select("id,title,slug");
    if (error) { console.log("  ❌ " + error.message); return; }

    // ── Cari slug yang tidak cocok dengan bentuk API ───────────────────
    const rusak = [];
    for (const x of a || []) {
        const asli = String(x.slug || "");
        const benar = bentukApi(asli);
        if (asli !== benar) rusak.push({ id: x.id, judul: x.title, asli, benar });
    }

    console.log(`  total berita     : ${(a || []).length}`);
    console.log(`  slug TIDAK cocok : ${rusak.length}\n`);

    if (!rusak.length) {
        console.log(`  ✅ Semua slug sudah cocok dengan API.\n`);
        return;
    }

    // ── Rencanakan slug baru + pastikan unik ───────────────────────────
    const dipakai = new Set();
    for (const x of a || []) {
        const s = String(x.slug || "");
        if (!rusak.find((r) => r.id === x.id)) dipakai.add(s);
    }

    const rencana = [];
    for (const r of rusak) {
        const dasar = r.benar || ("berita-" + r.id);
        let s = dasar;

        let n = 1;
        while (dipakai.has(s)) { s = dasar + "-" + (++n); }
        dipakai.add(s);

        rencana.push({ ...r, baru: s });
    }

    console.log(`  ── CONTOH PERUBAHAN (10 pertama) ──\n`);
    rencana.slice(0, 10).forEach((r) => {
        console.log(`  [${r.id}] ${String(r.judul || "").slice(0, 50)}`);
        console.log(`      lama : ${r.asli}`);
        console.log(`      baru : ${r.baru}`);
    });

    if (MODE !== "perbaiki") {
        console.log(`\n  (mode periksa -- tidak diubah)\n`);
        return;
    }

    // ── Jalankan ───────────────────────────────────────────────────────
    console.log(`\n  ── MEMPERBAIKI ──\n`);
    let sukses = 0, gagal = 0;

    for (const r of rencana) {
        const { error: e } = await sb.from("news_articles").update({ slug: r.baru }).eq("id", r.id);
        if (e) { console.log(`  ❌ [${r.id}] ${e.message.slice(0, 50)}`); gagal++; }
        else sukses++;
    }

    console.log(`  berhasil : ${sukses}`);
    console.log(`  gagal    : ${gagal}\n`);

    // ── Verifikasi: SEMUA slug harus cocok dengan API ──────────────────
    const { data: sesudah } = await sb.from("news_articles").select("id,title,slug");
    const sisa = (sesudah || []).filter((x) => String(x.slug || "") !== bentukApi(x.slug));

    console.log(`  ═══ VERIFIKASI ═══`);
    console.log(`    total berita        : ${(sesudah || []).length}`);
    console.log(`    slug TIDAK cocok    : ${sisa.length}  ${sisa.length === 0 ? "✅" : "❌"}`);

    const kembar = [];
    const peta = {};
    for (const x of sesudah || []) {
        const s = String(x.slug || "");
        if (peta[s]) kembar.push([peta[s], x.id]);
        else peta[s] = x.id;
    }
    console.log(`    slug kembar         : ${kembar.length}  ${kembar.length === 0 ? "✅" : "❌"}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
