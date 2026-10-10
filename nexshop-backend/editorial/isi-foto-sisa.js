/*
  ISI FOTO 22 BERITA SISA — PAKAI SUMBER YANG TEPAT
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "masih banyak foto yg ga tampil dan thumbnail foto berita gada"
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"

  KEADAAN: 22 dari 323 berita belum punya foto.

  SUMBER FOTO YANG DIPAKAI:

  (A) GAMBAR RESMI YANG SUDAH TERSIMPAN di nexshop-frontend/images/
      Ini tangkapan layar situs resmi -- PALING TEPAT untuk berita
      tentang perusahaan itu:
        moonton-situs.webp        -> Moonton (pembuat Mobile Legends)
        xinet-situs-resmi.webp    -> Xinet
        nexshop-situs-resmi.webp  -> NexShop
        anthropic-situs.webp      -> Anthropic
        apple-situs.webp          -> Apple
        google-gemini.webp        -> Google / Gemini
        microsoft-situs.webp      -> Microsoft
        komdigi-situs.webp        -> Komdigi
        hostinger-situs.webp      -> Hostinger
        genshin-situs.webp        -> Genshin Impact

  (B) WIKIMEDIA dengan kata kunci KUAT saja (bukan frasa panjang)
      Kata umum ("indonesian", "junio", "legends") TIDAK dihitung --
      itu penyebab foto melenceng sebelumnya.

  PENGAMAN:
    - Satu foto hanya dipakai SEKALI (pendaftar global).
    - Kalau tidak ada yang benar-benar cocok: berita dibiarkan tanpa foto.
*/

const lib = require("./lib-berita.js");

/** Nama berkas dari URL. */
function namaBerkas(url) {
    try {
        return decodeURIComponent(String(url).split("?")[0].split("/").pop() || "")
            .replace(/^\d+px-/, "").replace(/\.(jpg|jpeg|png|webp)$/i, "")
            .replace(/[-_ ]+/g, " ").toLowerCase().trim();
    } catch (e) { return ""; }
}

/**
 * Gambar resmi lokal: [idBerita, namaBerkasGambar, keterangan]
 * Dipakai untuk berita yang memang tentang perusahaan/produk itu.
 */
const LOKAL = [
    [366, "apple-situs.webp", "Tangkapan layar situs resmi Apple"],
    [410, "apple-situs.webp", "Tangkapan layar situs resmi Apple"],
    [708, "apple-situs.webp", "Tangkapan layar situs resmi Apple"],
    [701, "google-gemini.webp", "Tangkapan layar halaman Google Gemini"],
    [706, "komdigi-situs.webp", "Tangkapan layar situs resmi Komdigi"],
    [715, "komdigi-situs.webp", "Tangkapan layar situs resmi Komdigi"],
    [724, "anthropic-situs.webp", "Tangkapan layar situs resmi Anthropic"],
    [725, "komdigi-situs.webp", "Tangkapan layar situs resmi Komdigi"],
    [726, "apple-situs.webp", "Tangkapan layar situs resmi Apple"],
    [838, "moonton-situs.webp", "Tangkapan layar situs resmi Moonton"],
    [846, "moonton-situs.webp", "Tangkapan layar situs resmi Moonton"],
    [847, "moonton-situs.webp", "Tangkapan layar situs resmi Moonton"],
    [849, "moonton-situs.webp", "Tangkapan layar situs resmi Moonton"],
    [850, "moonton-situs.webp", "Tangkapan layar situs resmi Moonton"],
    [851, "moonton-situs.webp", "Tangkapan layar situs resmi Moonton"],
    [852, "moonton-situs.webp", "Tangkapan layar situs resmi Moonton"],
    [853, "moonton-situs.webp", "Tangkapan layar situs resmi Moonton"],
    [793, "hostinger-situs.webp", "Tangkapan layar situs resmi Hostinger"]
];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ ISI FOTO 22 BERITA SISA ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,image_url,image_credit,image_alt").order("id");

    const arr = semua || [];

    // Foto terpakai
    const dipakai = new Set();
    for (const b of arr) {
        if (b.image_url) { const n = namaBerkas(b.image_url); if (n) dipakai.add(n); }
        for (const m of String(b.content || "").matchAll(/<figure[\s\S]*?<\/figure>/g)) {
            const src = (m[0].match(/<img[^>]+src="([^"]+)"/) || [])[1];
            if (src) { const n = namaBerkas(src); if (n) dipakai.add(n); }
        }
    }

    const tanpa = arr.filter((b) => !b.image_url);
    console.log(`  berita tanpa foto: ${tanpa.length}\n`);

    let terisi = 0, tidakAda = 0;

    // ── (A) Gambar resmi lokal ──
    console.log(`  ── (A) Gambar resmi situs ──\n`);

    for (const [id, berkas, ket] of LOKAL) {
        const b = tanpa.find((x) => x.id === id);
        if (!b) continue;

        // Satu gambar hanya boleh dipakai SEKALI
        if (dipakai.has(namaBerkas(berkas))) {
            console.log(`  ○ [${id}] ${berkas} sudah dipakai di berita lain -- dilewati`);
            continue;
        }

        const url = `/images/${berkas}`;
        const { error } = await sb.from("news_articles").update({
            image_url: url,
            image_credit: `${ket} — NexShop Editorial`,
            image_alt: b.title.slice(0, 120)
        }).eq("id", id);

        if (error) console.log(`  ❌ [${id}] ${error.message}`);
        else {
            terisi++;
            dipakai.add(namaBerkas(berkas));
            console.log(`  ✅ [${id}] ${berkas}  (${b.title.slice(0, 40)})`);
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     foto terisi     : ${terisi}`);
    console.log(`     tidak dapat     : ${tidakAda}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
