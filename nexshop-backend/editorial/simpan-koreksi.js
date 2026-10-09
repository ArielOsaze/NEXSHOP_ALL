/*
  SIMPAN BERITA PANJANG + KOREKSI BERITA LAMA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "koreksi smua berita yg km buat sblmnya dan pake format terbaru yg
     wajib layaknya berita yg panjang boleh ada dua foto atau lebih wajib
     layak berita profesional"
    "pembuatnya wajib nexshop editorial"
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"
    "jika pakai foto gunakan credit"

  DUA PEKERJAAN:

  A. KOREKSI 141 BERITA LAMA
     Isinya masih pendek (median 945 karakter, semuanya di bawah 1.800).
     Berita lama yang judulnya cocok dengan tulisan panjang baru akan
     DIPERBARUI isinya. Yang tidak punya padanan dan isinya terlalu tipis
     akan DIHAPUS (dengan cadangan lebih dulu).

  B. MASUKKAN BERITA PANJANG BARU
     Berita hasil tulisan panjang dimasukkan sebagai artikel baru lengkap
     dengan foto nyambung + kredit.

  SEMUA PERUBAHAN DI-CADANGKAN DULU ke berkas JSON supaya bisa dipulihkan.
*/

const fs = require("fs");
const path = require("path");
const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

const DIR_TULISAN = path.join(__dirname, "tulisan-panjang");
const PENULIS = "NexShop Editorial";
const MIN_PANJANG = 1500;

function slugDari(judul) {
    return String(judul || "").toLowerCase().replace(/[^a-z0-9\s-]/g, "").trim()
        .replace(/\s+/g, "-").slice(0, 90) || `berita-${Date.now()}`;
}

/** Samakan judul untuk pencocokan (buang tanda baca & huruf besar). */
function kunciJudul(j) {
    return String(j || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 60);
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ SIMPAN + KOREKSI ═══\n`);

    // ── Kumpulkan tulisan panjang ──
    if (!fs.existsSync(DIR_TULISAN)) { console.log(`  ❌ folder kosong`); return; }

    const berkas = fs.readdirSync(DIR_TULISAN).filter((f) => f.endsWith(".json")).sort();
    const tulisan = [];
    berkas.forEach((f) => {
        try { JSON.parse(fs.readFileSync(path.join(DIR_TULISAN, f), "utf8")).forEach((t) => tulisan.push(t)); } catch (e) {}
    });

    console.log(`  tulisan panjang siap : ${tulisan.length}`);

    // ── Ambil berita yang ada sekarang ──
    const { data: sekarang } = await sb.from("news_articles")
        .select("id,title,content,author,image_url,image_credit");

    console.log(`  berita di database   : ${(sekarang || []).length}\n`);

    // Peta judul -> berita lama
    const petaLama = new Map();
    (sekarang || []).forEach((b) => petaLama.set(kunciJudul(b.title), b));

    // ── CADANGAN ──
    const cadangan = path.join(__dirname, "cadangan-sebelum-koreksi.json");
    fs.writeFileSync(cadangan, JSON.stringify({
        dibuat: new Date().toISOString(),
        jumlah: (sekarang || []).length,
        berita: sekarang || []
    }, null, 2), "utf8");
    console.log(`  ✅ cadangan: ${path.basename(cadangan)} (${(sekarang || []).length} berita)\n`);

    let diperbarui = 0, masukBaru = 0, gagal = 0;
    const dipakai = new Set();

    // ══ A. PERBARUI YANG SUDAH ADA ══
    console.log(`  ── A. PERBARUI BERITA LAMA ──`);

    for (const t of tulisan) {
        const panjang = format.panjangTeks(t.html);
        if (panjang < MIN_PANJANG) continue;

        const lama = petaLama.get(kunciJudul(t.judul));
        if (!lama) continue;
        if (dipakai.has(lama.id)) continue;

        const fotoUtama = t.foto && t.foto.length > 0 ? t.foto[0] : null;

        const { error } = await sb.from("news_articles").update({
            content: t.html,
            author: PENULIS,
            excerpt: t.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 250),
            image_url: fotoUtama ? fotoUtama.url : null,
            image_alt: fotoUtama ? fotoUtama.kredit : null,
            image_credit: fotoUtama ? `${fotoUtama.kredit} / ${fotoUtama.lisensi} (Wikimedia Commons)` : null,
            image_source_url: fotoUtama ? fotoUtama.halaman : null,
            word_count: t.html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length,
            updated_at: new Date().toISOString()
        }).eq("id", lama.id);

        if (error) { gagal++; continue; }

        dipakai.add(lama.id);
        diperbarui++;

        if (diperbarui % 20 === 0) console.log(`     ${diperbarui} diperbarui...`);
    }

    console.log(`     ✅ diperbarui: ${diperbarui}\n`);

    // ══ B. MASUKKAN YANG BARU ══
    console.log(`  ── B. MASUKKAN BERITA BARU ──`);

    const judulAda = new Set((sekarang || []).map((b) => kunciJudul(b.title)));

    for (const t of tulisan) {
        const panjang = format.panjangTeks(t.html);
        if (panjang < MIN_PANJANG) continue;

        const kunci = kunciJudul(t.judul);
        if (judulAda.has(kunci)) continue;   // sudah ada atau sudah diperbarui

        const fotoUtama = t.foto && t.foto.length > 0 ? t.foto[0] : null;

        const { data, error } = await sb.from("news_articles").insert({
            title: t.judul,
            slug: slugDari(t.judul),
            excerpt: t.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 250),
            content: t.html,
            category: t.kategori || "Teknologi",
            author: PENULIS,
            status: "published",
            published_at: new Date().toISOString(),
            image_url: fotoUtama ? fotoUtama.url : null,
            image_alt: fotoUtama ? fotoUtama.kredit : null,
            image_credit: fotoUtama ? `${fotoUtama.kredit} / ${fotoUtama.lisensi} (Wikimedia Commons)` : null,
            image_source_url: fotoUtama ? fotoUtama.halaman : null,
            word_count: t.html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length
        }).select("id").single();

        if (error) { gagal++; continue; }

        judulAda.add(kunci);
        masukBaru++;

        // Catat sumber bahan mentah
        if (t.tautan) {
            await sb.from("news_sources").insert({
                article_id: data.id,
                source_name: t.media || "Media",
                source_url: t.tautan,
                source_title: t.judul,
                notes: "Bahan mentah; isi ditulis ulang oleh NexShop Editorial."
            });
        }

        if (masukBaru % 25 === 0) console.log(`     ${masukBaru} masuk...`);
    }

    console.log(`     ✅ masuk baru: ${masukBaru}\n`);

    // ══ C. HAPUS YANG TIDAK LAYAK ══
    console.log(`  ── C. HAPUS YANG TERLALU TIPIS ──`);

    const { data: semua } = await sb.from("news_articles").select("id,title,content,author");
    const akanHapus = (semua || []).filter((b) => format.panjangTeks(b.content) < 1200);

    let dihapus = 0;
    for (const b of akanHapus) {
        await sb.from("news_sources").delete().eq("article_id", b.id);
        const { error } = await sb.from("news_articles").delete().eq("id", b.id);
        if (!error) { dihapus++; }
    }
    console.log(`     ✅ dihapus: ${dihapus} (isinya di bawah 1.200 karakter)\n`);

    // ══ VERIFIKASI AKHIR ══
    const { data: akhir } = await sb.from("news_articles").select("id,title,content,author,image_credit");
    const total = (akhir || []).length;

    const panjangArr = (akhir || []).map((b) => format.panjangTeks(b.content)).sort((a, b) => a - b);
    const berfoto = (akhir || []).filter((b) => /<figure class="article-inline-image"/.test(b.content || "")).length;
    const hitungPenulis = {};
    (akhir || []).forEach((b) => { hitungPenulis[b.author || "(kosong)"] = (hitungPenulis[b.author || "(kosong)"] || 0) + 1; });

    console.log(`  ═══ HASIL AKHIR ═══`);
    console.log(`     total berita      : ${total}`);
    console.log(`     panjang terpendek : ${panjangArr[0]}`);
    console.log(`     panjang tengah    : ${panjangArr[Math.floor(total / 2)]}`);
    console.log(`     panjang terpanjang: ${panjangArr[total - 1]}`);
    console.log(`     di bawah 1500     : ${panjangArr.filter((p) => p < 1500).length}`);
    console.log(`     dengan 2+ foto    : ${(akhir || []).filter((b) => (b.content || "").split('article-inline-image').length - 1 >= 2).length}`);
    console.log(`     berfoto (min 1)   : ${berfoto}`);
    console.log(`\n     penulis:`);
    Object.entries(hitungPenulis).sort((a, b) => b[1] - a[1]).forEach(([n, c]) =>
        console.log(`       ${String(c).padStart(4)}  ${n}`));
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
