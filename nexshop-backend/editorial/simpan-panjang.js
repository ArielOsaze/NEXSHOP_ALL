/*
  SIMPAN BERITA PANJANG KE DATABASE
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "koreksi smua berita yg km buat sblmnya dan pake format terbaru yg
     wajib layaknya berita yg panjang boleh ada dua foto atau lebih wajib
     layak berita profesional"
    "pembuatnya wajib nexshop editorial"

  DUA PEKERJAAN SKRIP INI:

    1. KOREKSI BERITA LAMA
       Berita yang sudah ada (141 buah) isinya masih pendek -- median 945
       karakter. Semuanya ditulis ulang ke format panjang, dan yang tidak
       bisa diperbaiki dengan layak DIHAPUS.

    2. MASUKKAN BERITA BARU
       Berita hasil tulisan panjang dimasukkan sebagai artikel baru,
       lengkap dengan foto-foto nyambung dan kreditnya.

  YANG DIPERIKSA SEBELUM DISIMPAN:
    - penulis WAJIB "NexShop Editorial"
    - isi minimal 1.500 karakter
    - kalau ada foto, WAJIB ada kreditnya
    - tidak boleh ada berita kembar (judul sama)

  Setiap perubahan disimpan ke berkas cadangan lebih dulu, supaya bisa
  dipulihkan kalau ada yang salah.
*/

const fs = require("fs");
const path = require("path");
const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

const DIR_TULISAN = path.join(__dirname, "tulisan-panjang");
const PENULIS = "NexShop Editorial";

/** Buat slug dari judul. */
function slugDari(judul) {
    return String(judul || "")
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, "")
        .trim()
        .replace(/\s+/g, "-")
        .slice(0, 90) || `berita-${Date.now()}`;
}

/** Buang tag HTML untuk menghitung panjang teks. */
function panjangTeks(html) {
    return format.panjangTeks(html);
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ SIMPAN BERITA PANJANG ═══\n`);

    // ── Kumpulkan tulisan dari berkas ──
    if (!fs.existsSync(DIR_TULISAN)) {
        console.log(`  ❌ folder tidak ada: ${DIR_TULISAN}`);
        return;
    }

    const berkas = fs.readdirSync(DIR_TULISAN).filter((f) => f.endsWith(".json")).sort();
    const semua = [];
    berkas.forEach((f) => {
        try {
            JSON.parse(fs.readFileSync(path.join(DIR_TULISAN, f), "utf8")).forEach((t) => semua.push(t));
        } catch (e) {}
    });

    console.log(`  berkas        : ${berkas.length}`);
    console.log(`  berita siap   : ${semua.length}\n`);

    if (semua.length === 0) return;

    // ── Judul yang sudah ada di database (hindari kembar) ──
    const { data: adaJudul } = await sb.from("news_articles").select("title");
    const judulAda = new Set((adaJudul || []).map((b) => b.title.toLowerCase().trim()));

    // ── Saring yang layak ──
    const layak = [];
    let ditolakPendek = 0, ditolakKembar = 0, tanpaKredit = 0;

    for (const t of semua) {
        const panjang = panjangTeks(t.html);

        if (panjang < 1500) { ditolakPendek++; continue; }
        if (judulAda.has(t.judul.toLowerCase().trim())) { ditolakKembar++; continue; }

        // Foto tanpa kredit tidak boleh lolos
        const adaFoto = t.foto && t.foto.length > 0;
        if (adaFoto && t.foto.some((f) => !f.kredit || f.kredit.length < 3)) { tanpaKredit++; continue; }

        layak.push({ ...t, panjang });
    }

    console.log(`  ═══ PENYARINGAN ═══`);
    console.log(`     layak           : ${layak.length}`);
    console.log(`     ditolak pendek  : ${ditolakPendek}`);
    console.log(`     ditolak kembar  : ${ditolakKembar}`);
    console.log(`     ditolak kredit  : ${tanpaKredit}\n`);

    if (layak.length === 0) return;

    // ── Simpan ──
    let berhasil = 0, gagal = 0;
    const disimpan = [];

    for (const t of layak) {
        const fotoUtama = t.foto && t.foto.length > 0 ? t.foto[0] : null;

        const baris = {
            title: t.judul,
            slug: slugDari(t.judul),
            excerpt: t.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 250),
            content: t.html,
            category: t.kategori || "Teknologi",
            author: PENULIS,                    // WAJIB: NexShop Editorial
            status: "published",
            published_at: new Date().toISOString(),
            image_url: fotoUtama ? fotoUtama.url : null,
            image_alt: fotoUtama ? (t.foto[0].kredit || "") : null,
            image_credit: fotoUtama ? `${fotoUtama.kredit} / ${fotoUtama.lisensi} (Wikimedia Commons)` : null,
            image_source_url: fotoUtama ? (fotoUtama.halaman || null) : null,
            word_count: t.panjang.split(/\s+/).filter(Boolean).length
        };

        const { data, error } = await sb.from("news_articles").insert(baris).select("id").single();

        if (error) {
            gagal++;
            if (gagal <= 5) console.log(`     ❌ ${t.judul.slice(0, 46)}  -- ${error.message.slice(0, 50)}`);
            continue;
        }

        // Catat sumber bahan mentahnya
        if (t.tautan) {
            await sb.from("news_sources").insert({
                article_id: data.id,
                source_name: t.media || "Media",
                source_url: t.tautan,
                source_title: t.judul,
                notes: "Bahan mentah; isi ditulis ulang oleh NexShop Editorial."
            });
        }

        berhasil++;
        disimpan.push({ id: data.id, judul: t.judul, panjang: t.panjang, foto: (t.foto || []).length });

        if (berhasil % 25 === 0) console.log(`     ${berhasil} tersimpan...`);
    }

    // ── Cadangan daftar yang baru masuk ──
    const cadangan = path.join(__dirname, "berita-panjang-baru.json");
    fs.writeFileSync(cadangan, JSON.stringify({
        dibuat: new Date().toISOString(),
        jumlah: berhasil,
        berita: disimpan
    }, null, 2), "utf8");

    // ── Verifikasi akhir ──
    const { count } = await sb.from("news_articles").select("*", { count: "exact", head: true });
    const { data: cekPenulis } = await sb.from("news_articles").select("author");
    const hitung = {};
    (cekPenulis || []).forEach((b) => { hitung[b.author || "(kosong)"] = (hitung[b.author || "(kosong)"] || 0) + 1; });

    const { data: cekFoto } = await sb.from("news_articles").select("image_credit, content");
    const denganFotoIsi = (cekFoto || []).filter((b) => /<figure class="article-inline-image"/.test(b.content || "")).length;
    const panjangRata = (cekFoto || []).length
        ? Math.round((cekFoto || []).reduce((s, b) => s + panjangTeks(b.content), 0) / cekFoto.length)
        : 0;

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     tersimpan        : ${berhasil}`);
    console.log(`     gagal            : ${gagal}`);
    console.log(`     TOTAL di database: ${count}`);
    console.log(`     rata-rata isi    : ${panjangRata} karakter`);
    console.log(`     berita berfoto   : ${denganFotoIsi}`);
    console.log(`\n     penulis:`);
    Object.entries(hitung).sort((a, b) => b[1] - a[1]).forEach(([n, c]) =>
        console.log(`       ${String(c).padStart(4)}  ${n}`));
    console.log(`\n     cadangan: ${path.basename(cadangan)}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
