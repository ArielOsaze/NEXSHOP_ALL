/*
  PERIKSA: berapa berita yang benar-benar punya FOTO?

  Pemilik toko minta "semua foto gabole generate harus asli". Kalau
  image_url kosong, berita tampil tanpa gambar -- itu tidak memenuhi
  permintaan. Skrip ini menghitung dengan tepat berapa yang punya foto
  dan berapa yang tidak, lalu mencoba cari foto untuk yang kosong.
*/

const lib = require("./lib-berita.js");

(async () => {
    const sb = lib.db();

    const { data: semua, error } = await sb.from("news_articles")
        .select("id, title, category, image_url, image_credit");
    if (error) { console.log("  ❌ " + error.message); return; }

    const adaFoto = semua.filter((b) => b.image_url && (/^https?:\/\//i.test(b.image_url) || /^\/images\//i.test(b.image_url)));
            const tanpaFoto = semua.filter((b) => !b.image_url || !(/^https?:\/\//i.test(b.image_url) || /^\/images\//i.test(b.image_url)));

    console.log(`\n  ═══ FOTO DI DATABASE ═══`);
    console.log(`    total berita    : ${semua.length}`);
    console.log(`    punya foto      : ${adaFoto.length}`);
    console.log(`    TANPA foto      : ${tanpaFoto.length}`);
    console.log(`    kredit foto ada : ${semua.filter((b) => b.image_credit).length}`);

    if (tanpaFoto.length) {
        console.log(`\n  ═══ CONTOH YANG TANPA FOTO ═══`);
        tanpaFoto.slice(0, 8).forEach((b) => console.log(`    [${b.category}] ${b.title.slice(0, 55)}`));
    }

    // Uji: apakah kata kunci foto kita menghasilkan foto?
    console.log(`\n  ═══ UJI KATA KUNCI FOTO ═══`);
    const kataUji = [
        "Mobile Legends esports tournament", "esports competition arena",
        "technology computer", "smartphone mobile phone", "computer server data center",
        "internet network technology", "artificial intelligence computer",
        "software company office", "gaming tournament stage"
    ];
    for (const k of kataUji) {
        try {
            const f = await lib.cariFoto(k);
            console.log(`    ${f ? "✅" : "❌"} "${k}"${f ? "  → " + f.kredit.slice(0, 28) + " (" + f.lisensi + ")" : ""}`);
        } catch (e) {
            console.log(`    ❌ "${k}"  ${e.message.slice(0, 40)}`);
        }
        await new Promise((r) => setTimeout(r, 400));
    }
})().catch((e) => console.log("  ❌ " + e.message));
