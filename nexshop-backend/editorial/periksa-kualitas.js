/*
  PERIKSA KUALITAS JUDUL & ISI
  ═══════════════════════════════════════════════════════════════════════

  Kekhawatiran: sebagian judul terlihat aneh --
    "Kargo Goes Electric 🔌, Fore Compo"      (Inggris + emoji, terpotong)
    "Harlan + Holden Brews $12M ☕, RANS"      (Inggris + emoji)
  Itu ciri feed internasional (TechCrunch/Ars/Engadget) yang judulnya
  digabung atau dipotong.

  Portal ini berbahasa Indonesia, jadi judul seperti itu tidak pantas.
  Skrip ini mengukur berapa banyak dan menyiapkan daftar yang perlu
  dibersihkan.
*/

const lib = require("./lib-berita.js");

(async () => {
    const sb = lib.db();
    const { data: semua } = await sb.from("news_articles").select("id, slug, title, content, category, image_url, author");

    console.log(`\n  ═══ KUALITAS JUDUL (${semua.length} berita) ═══\n`);

    const emoji = semua.filter((b) => /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(b.title));
    const komaJudul = semua.filter((b) => /,\s*[A-Z][a-z]+ [A-Z]/.test(b.title));   // "..., Fore Compo"
    const tanya = semua.filter((b) => /\?$/.test(b.title) && b.title.length < 60);
    const sangatPendek = semua.filter((b) => b.title.length < 30);
    const isiPendek = semua.filter((b) => String(b.content || "").length < 1200);

    console.log(`    ada emoji        : ${emoji.length}`);
    console.log(`    judul terpotong  : ${komaJudul.length}`);
    console.log(`    judul < 30 kar   : ${sangatPendek.length}`);
    console.log(`    isi < 1.200 kar  : ${isiPendek.length}`);
    console.log(`    tanpa foto       : ${semua.filter((b) => !b.image_url).length}`);

    console.log(`\n  ═══ JUDUL DENGAN EMOJI ═══`);
    emoji.slice(0, 12).forEach((b) => console.log(`    [${b.author || "?"}] ${b.title.slice(0, 68)}`));

    console.log(`\n  ═══ JUDUL TERPOTONG (koma + nama) ═══`);
    komaJudul.slice(0, 12).forEach((b) => console.log(`    [${b.author || "?"}] ${b.title.slice(0, 68)}`));

    console.log(`\n  ═══ PER SUMBER (berapa berita) ═══`);
    const perSumber = {};
    semua.forEach((b) => { perSumber[b.author || "?"] = (perSumber[b.author || "?"] || 0) + 1; });
    Object.entries(perSumber).sort((a, b) => b[1] - a[1]).forEach(([s, n]) => console.log(`    ${String(n).padStart(3)}  ${s}`));

    console.log(`\n  ═══ ISI TERPANJANG & TERPENDEK ═══`);
    const urut = [...semua].sort((a, b) => String(b.content || "").length - String(a.content || "").length);
    console.log(`    terpanjang: ${String(urut[0].content || "").length} kar — ${urut[0].title.slice(0, 50)}`);
    console.log(`    terpendek : ${String(urut[urut.length - 1].content || "").length} kar — ${urut[urut.length - 1].title.slice(0, 50)}`);
    console.log(`    rata-rata : ${Math.round(semua.reduce((a, b) => a + String(b.content || "").length, 0) / semua.length)} kar`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
