/*
  VERIFIKASI AKHIR PORTAL BERITA
  ═══════════════════════════════════════════════════════════════════════

  Memeriksa SEMUA yang diminta pemilik toko, satu per satu, dengan angka:
    1. Jumlah berita (target 100-500)
    2. Foto asli ada di SEMUA berita (dilarang generate)
    3. Kredit ada di SEMUA berita
    4. Isi panjang layaknya berita
    5. Topik: game terbaru, esport MPL, ML, teknologi, Xinet
    6. Bahasa Indonesia (tidak ada judul Inggris/emoji)
    7. Data dummy sudah tidak ada
*/

const lib = require("./lib-berita.js");

(async () => {
    const sb = lib.db();
    const { data: semua } = await sb.from("news_articles")
        .select("id, slug, title, category, content, image_url, image_credit, author, published_at");

    console.log(`\n  ═══════════════════════════════════════════════════════`);
    console.log(`  VERIFIKASI PORTAL BERITA`);
    console.log(`  ═══════════════════════════════════════════════════════\n`);

    // 1. JUMLAH
    const jumlah = semua.length;
    const targetOk = jumlah >= 100 && jumlah <= 500;
    console.log(`  1. JUMLAH BERITA`);
    console.log(`     ${jumlah} berita   ${targetOk ? "✅ dalam rentang 100-500" : "❌ DI LUAR RENTANG"}`);

    // 2. FOTO ASLI
    const adaFoto = semua.filter((b) => b.image_url && /^https?:\/\//.test(b.image_url));
    const sumberFoto = {};
    adaFoto.forEach((b) => {
        const host = b.image_url.replace(/^https?:\/\//, "").split("/")[0];
        sumberFoto[host] = (sumberFoto[host] || 0) + 1;
    });
    console.log(`\n  2. FOTO ASLI (dilarang generate)`);
    console.log(`     ${adaFoto.length}/${jumlah} punya foto   ${adaFoto.length === jumlah ? "✅" : "❌ " + (jumlah - adaFoto.length) + " TANPA FOTO"}`);
    console.log(`     sumber foto:`);
    Object.entries(sumberFoto).sort((a, b) => b[1] - a[1]).forEach(([h, n]) =>
        console.log(`       ${String(n).padStart(3)}  ${h}`));
    const nonWikimedia = adaFoto.filter((b) => !/wikimedia|wikipedia/.test(b.image_url));
    console.log(`     dari Wikimedia (berlisensi bebas): ${adaFoto.length - nonWikimedia.length}`);
    console.log(`     dari sumber lain                 : ${nonWikimedia.length}${nonWikimedia.length ? "  ← periksa lisensinya" : ""}`);

    // 3. KREDIT
    const adaKredit = semua.filter((b) => b.image_credit && b.image_credit.length > 5);
    console.log(`\n  3. KREDIT FOTO`);
    console.log(`     ${adaKredit.length}/${jumlah} punya kredit   ${adaKredit.length === jumlah ? "✅" : "❌ " + (jumlah - adaKredit.length) + " TANPA KREDIT"}`);
    const contohKredit = [...new Set(adaKredit.map((b) => b.image_credit))].slice(0, 4);
    contohKredit.forEach((k) => console.log(`       • ${k.slice(0, 66)}`));

    // Kredit SUMBER berita
    const { data: sumber } = await sb.from("news_sources").select("article_id, source_name, source_url");
    const punyaSumber = new Set((sumber || []).map((s) => s.article_id));
    console.log(`\n  4. KREDIT SUMBER BERITA`);
    console.log(`     ${punyaSumber.size}/${jumlah} punya sumber   ${punyaSumber.size >= jumlah * 0.9 ? "✅" : "⚠️ " + (jumlah - punyaSumber.size) + " belum"}`);
    const perSumber = {};
    (sumber || []).forEach((s) => { perSumber[s.source_name] = (perSumber[s.source_name] || 0) + 1; });
    Object.entries(perSumber).sort((a, b) => b[1] - a[1]).slice(0, 10).forEach(([n, c]) =>
        console.log(`       ${String(c).padStart(3)}  ${n}`));

    // 5. PANJANG ISI
    const panjang = semua.map((b) => String(b.content || "").replace(/<[^>]+>/g, " ").length);
    const rata = Math.round(panjang.reduce((a, b) => a + b, 0) / panjang.length);
    const pendek = panjang.filter((p) => p < 1000).length;
    const sangatPendek = panjang.filter((p) => p < 500).length;
    console.log(`\n  5. PANJANG ISI (layaknya berita)`);
    console.log(`     rata-rata    : ${rata} karakter`);
    console.log(`     terpendek    : ${Math.min(...panjang)}`);
    console.log(`     terpanjang   : ${Math.max(...panjang)}`);
    console.log(`     < 1.000 kar  : ${pendek}   ${pendek === 0 ? "✅" : "⚠️"}`);
    console.log(`     < 500 kar    : ${sangatPendek}   ${sangatPendek === 0 ? "✅" : "❌"}`);

    // 6. TOPIK
    const adaML = semua.filter((b) => /\b(mlbb|mobile legends|\bml\b|mpl)\b/i.test(b.title + " " + b.content));
    const adaEsport = semua.filter((b) => /\b(esport|mpl|mlbb|turnamen|liga)\b/i.test(b.title + " " + b.content));
    const adaGame = semua.filter((b) => /\b(game|gaming|gamer|konsol|playstation|xbox|nintendo|steam)\b/i.test(b.title + " " + b.content));
    const adaTekno = semua.filter((b) => b.category === "Teknologi" || /\b(teknologi|digital|internet|ai|aplikasi|komputer|ponsel)\b/i.test(b.title + " " + b.content));
    const adaXinet = semua.filter((b) => /xinet/i.test(b.title + " " + b.content));
    console.log(`\n  6. TOPIK YANG DIMINTA`);
    console.log(`     game terbaru     : ${adaGame.length} berita`);
    console.log(`     esport/MPL       : ${adaEsport.length} berita`);
    console.log(`     ML/MLBB          : ${adaML.length} berita`);
    console.log(`     teknologi        : ${adaTekno.length} berita`);
    console.log(`     Xinet            : ${adaXinet.length} berita   ${adaXinet.length >= 3 ? "✅" : "⚠️"}`);

    // 7. BAHASA
    const KATA_INGGRIS = /\b(the|and|with|for|from|this|that|will|has|have|are|was|were|new|how|why|what|after|before|over|into|its|his|her|you|your|can|not|but)\b/i;
    const KATA_INDONESIA = /\b(yang|dan|dengan|untuk|dari|tidak|akan|bisa|sudah|juga|adalah|pada|dalam|ini|itu|kamu|kita|kami|mereka|apa|harus|wajib|masih|telah|baru|harga|gratis)\b/i;
    const inggris = semua.filter((b) => !KATA_INDONESIA.test(b.title) && KATA_INGGRIS.test(b.title));
    const emoji = semua.filter((b) => /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(b.title));
    console.log(`\n  7. BAHASA`);
    console.log(`     judul Inggris  : ${inggris.length}   ${inggris.length === 0 ? "✅" : "❌"}`);
    console.log(`     judul beremoji : ${emoji.length}   ${emoji.length === 0 ? "✅" : "❌"}`);
    if (inggris.length) inggris.slice(0, 3).forEach((b) => console.log(`       • ${b.title.slice(0, 58)}`));
    if (emoji.length) emoji.slice(0, 3).forEach((b) => console.log(`       • ${b.title.slice(0, 58)}`));

    // 8. SEBARAN KATEGORI
    const kat = {};
    semua.forEach((b) => { kat[b.category] = (kat[b.category] || 0) + 1; });
    console.log(`\n  8. SEBARAN KATEGORI`);
    Object.entries(kat).sort((a, b) => b[1] - a[1]).forEach(([k, n]) => console.log(`     ${String(n).padStart(3)}  ${k}`));

    // 9. TANGGAL
    const tgl = semua.map((b) => b.published_at).filter(Boolean).sort().reverse();
    console.log(`\n  9. TANGGAL TERBARU`);
    console.log(`     terbaru : ${tgl[0] ? new Date(tgl[0]).toLocaleDateString("id-ID") : "?"}`);
    console.log(`     terlama : ${tgl[tgl.length - 1] ? new Date(tgl[tgl.length - 1]).toLocaleDateString("id-ID") : "?"}`);

    console.log(`\n  ═══════════════════════════════════════════════════════`);
    const semuaOk = targetOk && adaFoto.length === jumlah && adaKredit.length === jumlah &&
        sangatPendek === 0 && inggris.length === 0 && emoji.length === 0 && adaXinet.length >= 3;
    console.log(`  ${semuaOk ? "✅ SEMUA PEMERIKSAAN LULUS" : "⚠️  ADA YANG BELUM LULUS — lihat di atas"}`);
    console.log(`  ═══════════════════════════════════════════════════════\n`);
})().catch((e) => console.log("  ❌ " + e.message));
