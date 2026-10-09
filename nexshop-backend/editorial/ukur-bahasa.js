/*
  UKUR BAHASA SETIAP BERITA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "kok jdi berita bahasa inggris sih"

  Penyebab: sebagian sumber yang dipakai adalah media berbahasa Inggris
  (IGN, PC Gamer, Eurogamer, Dexerto, Wired, TechCrunch, Ars Technica,
  Engadget, The Verge, GameSpot, Game Rant, The Esports Advocate). Isi
  beritanya ikut berbahasa Inggris.

  Skrip ini mengukur dengan CIRI BAHASA, bukan dugaan:

    Bahasa Indonesia: banyak kata fungsi khas -- "yang", "dan", "di",
      "dengan", "untuk", "dari", "pada", "ini", "itu", "tidak", "akan",
      "juga", "bisa", "dalam", "adalah", "karena", "tersebut", "para",
      "sebagai", "oleh", "ke", "saat", "telah", "masih", "lebih".

    Bahasa Inggris: banyak kata fungsi khas -- "the", "and", "of", "to",
      "in", "is", "that", "for", "with", "this", "it", "as", "are",
      "was", "were", "have", "has", "will", "from", "by", "on", "at".

  Hasilnya: daftar berita Inggris yang harus diganti, dan berita Indonesia
  yang dipertahankan.
*/

const fs = require("fs");
const path = require("path");
const lib = require("./lib-berita.js");

const KATA_ID = ["yang", "dan", "di", "dengan", "untuk", "dari", "pada", "ini", "itu",
    "tidak", "akan", "juga", "bisa", "dalam", "adalah", "karena", "tersebut",
    "para", "sebagai", "oleh", "ke", "saat", "telah", "masih", "lebih", "atau",
    "kata", "ujar", "menurut", "sebut", "dapat", "harus", "sudah", "belum",
    "serta", "namun", "tetapi", "setelah", "sebelum", "agar", "jika", "bila",
    "tersebut", "mereka", "kami", "kita", "saya", "dia", "nya", "pun", "lah"];

const KATA_EN = ["the", "and", "of", "to", "in", "is", "that", "for", "with", "this",
    "it", "as", "are", "was", "were", "have", "has", "will", "from", "by",
    "on", "at", "be", "been", "but", "not", "you", "we", "they", "their",
    "there", "which", "when", "what", "who", "how", "all", "can", "more",
    "one", "out", "up", "about", "into", "than", "them", "these", "some"];

/** Hitung proporsi kata Indonesia vs Inggris dalam sebuah teks. */
function ukurBahasa(teks) {
    const kata = String(teks || "").toLowerCase()
        .replace(/<[^>]+>/g, " ")
        .replace(/[^a-z\s]/g, " ")
        .split(/\s+/)
        .filter((k) => k.length > 1);

    if (kata.length < 20) return { id: 0, en: 0, jumlah: kata.length, bahasa: "?" };

    let id = 0, en = 0;
    const himpunanID = new Set(KATA_ID);
    const himpunanEN = new Set(KATA_EN);

    for (const k of kata) {
        if (himpunanID.has(k)) id++;
        if (himpunanEN.has(k)) en++;
    }

    const propID = id / kata.length;
    const propEN = en / kata.length;

    let bahasa = "?";
    if (propID > propEN * 1.5) bahasa = "ID";
    else if (propEN > propID * 1.5) bahasa = "EN";
    else bahasa = "campur";

    return { id: propID, en: propEN, jumlah: kata.length, bahasa };
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ UKUR BAHASA BERITA ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,author,category")
        .order("id");

    console.log(`  total berita: ${(semua || []).length}\n`);

    const hitung = { ID: 0, EN: 0, campur: 0, "?": 0 };
    const beritaEN = [];
    const beritaCampur = [];

    for (const b of semua || []) {
        const judul = ukurBahasa(b.title);
        const isi = ukurBahasa(b.content);

        // Bahasa berita ditentukan dari ISI (lebih panjang & andal)
        const bahasa = isi.bahasa === "?" ? judul.bahasa : isi.bahasa;
        hitung[bahasa] = (hitung[bahasa] || 0) + 1;

        if (bahasa === "EN") beritaEN.push({ id: b.id, title: b.title, propEN: isi.en });
        if (bahasa === "campur") beritaCampur.push({ id: b.id, title: b.title, propID: isi.id, propEN: isi.en });
    }

    console.log(`  ═══ HASIL PENGUKURAN ═══`);
    console.log(`     Indonesia : ${hitung.ID}`);
    console.log(`     Inggris   : ${hitung.EN}`);
    console.log(`     campur    : ${hitung.campur}`);
    console.log(`     tidak jelas: ${hitung["?"]}`);

    if (beritaEN.length) {
        console.log(`\n  ═══ BERITA BAHASA INGGRIS (${beritaEN.length}) ═══`);
        beritaEN.slice(0, 40).forEach((b) =>
            console.log(`     [${b.id}] ${b.title.slice(0, 66)}`));
        if (beritaEN.length > 40) console.log(`     ... dan ${beritaEN.length - 40} lagi`);
    }

    if (beritaCampur.length) {
        console.log(`\n  ═══ BERITA CAMPUR (${beritaCampur.length}) — 10 contoh ═══`);
        beritaCampur.slice(0, 10).forEach((b) =>
            console.log(`     [${b.id}] ${b.title.slice(0, 60)}`));
    }

    // Simpan daftar untuk dipakai skrip perbaikan
    const jalur = path.join(__dirname, "daftar-bahasa.json");
    fs.writeFileSync(jalur, JSON.stringify({
        dibuat: new Date().toISOString(),
        hitung,
        inggris: beritaEN.map((b) => b.id),
        campur: beritaCampur.map((b) => b.id)
    }, null, 2), "utf8");

    console.log(`\n     disimpan: ${path.basename(jalur)}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
