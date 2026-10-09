/*
  HAPUS BERITA BAHASA INGGRIS
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "kok jdi berita bahasa inggris sih"

  Sebabnya: sumber yang dipakai memuat media berbahasa Inggris:
    IGN, PC Gamer, Eurogamer, Dexerto, Wired, TechCrunch, Ars Technica,
    Engadget, The Verge, GameSpot, Game Rant, The Esports Advocate

  Terukur: 152 dari 305 berita berbahasa Inggris. Semuanya dihapus, karena
  memperbaiki satu per satu tidak mungkin -- isinya memang ditulis dalam
  bahasa Inggris, bukan diterjemahkan.

  Berita yang dihapus DISALIN dulu ke berkas cadangan.

  Setelah ini, sumbernya diganti dengan media Indonesia saja.
*/

const fs = require("fs");
const path = require("path");
const lib = require("./lib-berita.js");

const KATA_ID = ["yang", "dan", "di", "dengan", "untuk", "dari", "pada", "ini", "itu",
    "tidak", "akan", "juga", "bisa", "dalam", "adalah", "karena", "tersebut",
    "para", "sebagai", "oleh", "ke", "saat", "telah", "masih", "lebih", "atau",
    "kata", "ujar", "menurut", "sebut", "dapat", "harus", "sudah", "belum",
    "serta", "namun", "tetapi", "setelah", "sebelum", "agar", "jika", "bila",
    "mereka", "kami", "kita", "saya", "dia", "nya", "pun", "lah"];

const KATA_EN = ["the", "and", "of", "to", "in", "is", "that", "for", "with", "this",
    "it", "as", "are", "was", "were", "have", "has", "will", "from", "by",
    "on", "at", "be", "been", "but", "not", "you", "we", "they", "their",
    "there", "which", "when", "what", "who", "how", "all", "can", "more",
    "one", "out", "up", "about", "into", "than", "them", "these", "some"];

/** Apakah teks ini berbahasa Inggris? */
function bahasaInggris(teks) {
    const kata = String(teks || "").toLowerCase()
        .replace(/<[^>]+>/g, " ")
        .replace(/[^a-z\s]/g, " ")
        .split(/\s+/)
        .filter((k) => k.length > 1);

    if (kata.length < 20) return false;

    const himpunanID = new Set(KATA_ID);
    const himpunanEN = new Set(KATA_EN);

    let id = 0, en = 0;
    for (const k of kata) {
        if (himpunanID.has(k)) id++;
        if (himpunanEN.has(k)) en++;
    }

    // Inggris kalau kata fungsi Inggris lebih banyak 1,5x lipat
    return en > id * 1.5;
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ HAPUS BERITA BAHASA INGGRIS ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,author,category,image_url");

    console.log(`  total berita: ${(semua || []).length}\n`);

    const akanHapus = (semua || []).filter((b) => bahasaInggris(b.content) || bahasaInggris(b.title));

    console.log(`  berita bahasa Inggris: ${akanHapus.length}\n`);

    if (akanHapus.length === 0) { console.log("  ✅ tidak ada yang perlu dihapus\n"); return; }

    // ── Cadangan ──
    const cadangan = path.join(__dirname, "berita-inggris-dihapus.json");
    fs.writeFileSync(cadangan, JSON.stringify({
        dibuat: new Date().toISOString(),
        jumlah: akanHapus.length,
        berita: akanHapus
    }, null, 2), "utf8");
    console.log(`  ✅ cadangan: ${path.basename(cadangan)}\n`);

    // ── Hapus ──
    let berhasil = 0, gagal = 0;

    for (const b of akanHapus) {
        await sb.from("news_sources").delete().eq("article_id", b.id);
        const { error } = await sb.from("news_articles").delete().eq("id", b.id);

        if (error) {
            gagal++;
            if (gagal <= 3) console.log(`     ❌ [${b.id}] ${error.message.slice(0, 50)}`);
        } else {
            berhasil++;
            if (berhasil <= 8) console.log(`     ✅ [${b.id}] ${b.title.slice(0, 56)}`);
        }
    }

    // ── Verifikasi ──
    const { data: akhir } = await sb.from("news_articles").select("id,title,content,category");
    const sisaEN = (akhir || []).filter((b) => bahasaInggris(b.content) || bahasaInggris(b.title)).length;

    const perKategori = {};
    (akhir || []).forEach((b) => { perKategori[b.category] = (perKategori[b.category] || 0) + 1; });

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     dihapus          : ${berhasil}`);
    console.log(`     gagal            : ${gagal}`);
    console.log(`     TOTAL tersisa    : ${(akhir || []).length}`);
    console.log(`     masih Inggris    : ${sisaEN}  (harus 0)`);
    console.log(`\n     per kategori:`);
    Object.entries(perKategori).sort((a, b) => b[1] - a[1]).forEach(([c, n]) =>
        console.log(`       ${String(n).padStart(4)}  ${c}`));
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
