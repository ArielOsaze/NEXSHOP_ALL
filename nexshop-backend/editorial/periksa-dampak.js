/*
  PERIKSA DAMPAK PROSES YANG DIHENTIKAN
  ═══════════════════════════════════════════════════════════════════════

  Proses `perbaiki-foto-kembar2.js` dihentikan karena menemukan masalah:
  foto pengganti kadang MELENceng karena pencocokan kata yang terlalu longgar.

  Contoh nyata:
      Berita: "Anthropic LOBI Vatikan Soal Teknologi AI"
              (lobi = melobi / memengaruhi)
      Foto  : "Lobi potter", "lobi Musée d'Angoulême"
              (lobi = ruang tamu gedung)
      -> kata sama, ARTI BEDA. Foto melenceng.

  Yang diperiksa sekarang:
    1. Berapa foto KEMBAR yang tersisa (target 0)
    2. Apakah ada foto yang jelas MELENceng (kata umum cocok tapi arti beda)
    3. Apakah ada foto yang HILANG tanpa alasan (berita jadi tanpa foto)
    4. Apakah ada kerusakan lain (figcaption hilang, HTML rusak)

  Daftar kata berbahaya: kata Indonesia yang punya arti ganda dan sering
  dipakai sebagai nama tempat/benda di Wikimedia.
*/

const lib = require("./lib-berita.js");

/** Kata yang berbahaya kalau dipakai sebagai kunci pencarian foto. */
const BAHAYA = [
    { kata: "lobi", arti: "melobi (bukan ruang tamu)" },
    { kata: "jalan", arti: "jalan (bukan nama perusahaan)" },
    { kata: "bank", arti: "bank (bukan tepi sungai)" },
    { kata: "kunci", arti: "kunci (bukan alat pembuka)" },
    { kata: "meja", arti: "meja (bukan nama orang)" },
    { kata: "kursi", arti: "kursi (bukan jabatan)" },
    { kata: "pohon", arti: "pohon (bukan struktur data)" },
    { kata: "buku", arti: "buku (bukan pembukuan)" },
    { kata: "kepala", arti: "kepala (bukan bagian tubuh)" },
    { kata: "rumah", arti: "rumah (bukan perusahaan)" },
    { kata: "gambar", arti: "gambar (bukan melukis)" },
    { kata: "peta", arti: "peta (bukan pemetaan)" },
    { kata: "potter", arti: "nama orang" },
    { kata: "waiting room", arti: "ruang tunggu" },
    { kata: "museum", arti: "museum" }
];

/** Nama berkas dari URL. */
function namaBerkas(url) {
    try {
        return decodeURIComponent(String(url).split("?")[0].split("/").pop() || "")
            .replace(/^\d+px-/, "").replace(/\.(jpg|jpeg|png|webp)$/i, "")
            .replace(/[-_ ]+/g, " ").toLowerCase().trim();
    } catch (e) { return ""; }
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ DAMPAK PROSES YANG DIHENTIKAN ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,image_url,image_credit")
        .order("id");

    const berita = semua || [];

    // ── 1. Foto kembar ──
    const peta = new Map();
    let totalFoto = 0;

    for (const b of berita) {
        const daftar = [];
        if (b.image_url) daftar.push(b.image_url);
        for (const f of String(b.content || "").matchAll(/<figure[^>]*>[\s\S]*?<\/figure>/g)) {
            const src = (f[0].match(/<img[^>]+src="([^"]+)"/) || [])[1];
            if (src) daftar.push(src);
        }
        for (const u of daftar) {
            totalFoto++;
            const n = namaBerkas(u);
            if (!n) continue;
            if (!peta.has(n)) peta.set(n, []);
            peta.get(n).push(b.id);
        }
    }

    const kembar = [...peta.entries()].filter(([, ids]) => new Set(ids).size > 1);

    // ── 2. Foto melenceng (kata berbahaya) ──
    const melenceng = [];
    for (const b of berita) {
        const daftar = [];
        if (b.image_url) daftar.push({ u: b.image_url, j: "utama" });
        for (const f of String(b.content || "").matchAll(/<figure[^>]*>[\s\S]*?<\/figure>/g)) {
            const src = (f[0].match(/<img[^>]+src="([^"]+)"/) || [])[1];
            if (src) daftar.push({ u: src, j: "sisipan" });
        }
        for (const d of daftar) {
            const n = namaBerkas(d.u);
            for (const x of BAHAYA) {
                if (n.includes(x.kata)) {
                    // Cek apakah judul beritanya memang soal benda itu
                    const judul = b.title.toLowerCase();
                    const nyambung = judul.includes(x.kata);
                    melenceng.push({ id: b.id, judul: b.title, foto: n, jenis: d.j, kata: x.kata, arti: x.arti, nyambung });
                    break;
                }
            }
        }
    }

    // ── 3. Berita yang kehilangan foto utama ──
    const tanpaFoto = berita.filter((b) => !b.image_url);

    // ── 4. Kerusakan HTML ──
    let htmlRusak = 0;
    const contohRusak = [];
    for (const b of berita) {
        const isi = String(b.content || "");
        const buka = (isi.match(/<figure/g) || []).length;
        const tutup = (isi.match(/<\/figure>/g) || []).length;
        const capBuka = (isi.match(/<figcaption/g) || []).length;
        const capTutup = (isi.match(/<\/figcaption>/g) || []).length;

        if (buka !== tutup || capBuka !== capTutup) {
            htmlRusak++;
            if (contohRusak.length < 6) contohRusak.push({ id: b.id, buka, tutup, capBuka, capTutup });
        }
    }

    // ── LAPORAN ──
    console.log(`  total berita        : ${berita.length}`);
    console.log(`  total foto          : ${totalFoto}`);
    console.log(`  nama berkas unik    : ${peta.size}`);
    console.log(`  berita tanpa foto   : ${tanpaFoto.length}`);
    console.log(`  HTML rusak          : ${htmlRusak}`);
    console.log("");

    console.log(`  ── 1. FOTO KEMBAR ──`);
    if (kembar.length === 0) console.log(`     ✅ TIDAK ADA`);
    else {
        console.log(`     ❌ ${kembar.length} foto dipakai di 2+ berita:`);
        kembar.slice(0, 10).forEach(([n, ids]) =>
            console.log(`        "${n.slice(0, 46)}" -> berita ${[...new Set(ids)].join(", ")}`));
    }

    console.log(`\n  ── 2. FOTO MELENceng (kata arti ganda) ──`);
    const benar2Melenceng = melenceng.filter((m) => !m.nyambung);
    if (benar2Melenceng.length === 0) console.log(`     ✅ TIDAK ADA`);
    else {
        console.log(`     ❌ ${benar2Melenceng.length} foto perlu diperiksa:`);
        benar2Melenceng.slice(0, 10).forEach((m) =>
            console.log(`        [${m.id}] "${m.judul.slice(0, 40)}"`));
    }
    benar2Melenceng.slice(0, 10).forEach((m) =>
        console.log(`             foto: ${m.foto.slice(0, 46)}  (kata "${m.kata}" = ${m.arti})`));

    console.log(`\n  ── 4. KERUSAKAN HTML ──`);
    if (htmlRusak === 0) console.log(`     ✅ TIDAK ADA`);
    else {
        contohRusak.forEach((c) =>
            console.log(`        [${c.id}] figure ${c.buka}/${c.tutup}  figcaption ${c.capBuka}/${c.capTutup}`));
    }

    console.log(`\n  ═══ KESIMPULAN ═══`);
    const masalah = kembar.length + benar2Melenceng.length + htmlRusak;
    console.log(`     ${masalah === 0 ? "✅ TIDAK ADA MASALAH" : `❌ ${masalah} masalah harus diperbaiki`}\n`);

})().catch((e) => console.log("  ❌ " + e.message));
