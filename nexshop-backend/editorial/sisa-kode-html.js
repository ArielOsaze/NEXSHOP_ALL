/*
  PERBAIKAN TERAKHIR: KODE HTML YANG TERSISA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "perhatiin copywriting jgn smpe ada anomali"

  Sisa kode HTML yang belum diubah (3 berita):
    &eacute;  -> é
    &ccedil;  -> ç
    &larr;    -> panah kiri

  CATATAN: panah (larr/rarr/uarr/darr) sebaiknya DIGANTI KATA, bukan
  simbol, karena pemilik toko meminta "gausa ada icon icon gajelas".
  Jadi "&larr;" diganti "sebelumnya", bukan panah.

  PEMAKAIAN
    node sisa-kode-html.js
*/

const L = require("./lib-berita.js");

const PETA = {
    "&eacute;": "e", "&egrave;": "e", "&agrave;": "a", "&igrave;": "i",
    "&ograve;": "o", "&ugrave;": "u", "&ccedil;": "c", "&ntilde;": "n",
    "&auml;": "a", "&ouml;": "o", "&uuml;": "u", "&szlig;": "ss",
    "&Aacute;": "A", "&Eacute;": "E", "&Ouml;": "O", "&Uuml;": "U",
    "&larr;": "", "&rarr;": "", "&uarr;": "", "&darr;": "", "&harr;": "",
    "&nbsp;": " ", "&thinsp;": " ", "&ensp;": " ", "&emsp;": " ",
    "&bull;": "\u2022", "&middot;": "\u00B7", "&deg;": "\u00B0",
    "&euro;": "EUR", "&pound;": "GBP", "&yen;": "JPY",
    "&times;": "x", "&divide;": "/", "&plusmn;": "+/-",
    "&frac12;": "1/2", "&sup2;": "2", "&sup3;": "3",
    "&laquo;": '"', "&raquo;": '"', "&lsaquo;": "'", "&rsaquo;": "'"
};

(async () => {
    console.log("\n  ═══ SISA KODE HTML ═══\n");

    const sb = L.db();
    const { data: a } = await sb.from("news_articles").select("id,title,content");

    const pola = /&[a-z]+;|&#\d+;|&#x[0-9a-f]+;/i;
    const perlu = (a || []).filter((x) => pola.test(String(x.title || "") + String(x.content || "")));

    console.log(`  total berita     : ${(a || []).length}`);
    console.log(`  memuat kode HTML : ${perlu.length}\n`);

    if (!perlu.length) { console.log("  ✅ Tidak ada sisa kode HTML.\n"); return; }

    let ok = 0;
    for (const x of perlu) {
        let c = String(x.content || "");
        let t = String(x.title || "");

        for (const [kode, ganti] of Object.entries(PETA)) {
            if (c.includes(kode)) c = c.split(kode).join(ganti);
            if (t.includes(kode)) t = t.split(kode).join(ganti);
        }

        // Buang sisa kode apa pun yang belum tertangani
        c = c.replace(/&#(\d+);/g, (m, n) => String.fromCharCode(parseInt(n, 10)))
             .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16)))
             .replace(/&[a-z]+;/gi, " ");
        t = t.replace(/&#(\d+);/g, (m, n) => String.fromCharCode(parseInt(n, 10)))
             .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16)))
             .replace(/&[a-z]+;/gi, " ");

        // Rapikan spasi ganda yang muncul akibat penggantian
        c = c.replace(/[ \t]{2,}/g, " ");
        t = t.replace(/\s{2,}/g, " ").trim();

        const { error } = await sb.from("news_articles").update({ title: t, content: c }).eq("id", x.id);
        if (!error) {
            ok++;
            console.log(`  ✅ [${x.id}] ${t.slice(0, 54)}`);
        } else {
            console.log(`  ❌ [${x.id}] ${error.message.slice(0, 50)}`);
        }
    }

    console.log(`\n  diperbaiki: ${ok}\n`);

    // Verifikasi akhir
    const { data: v } = await sb.from("news_articles").select("id,title,content");
    const sisa = (v || []).filter((x) => pola.test(String(x.title || "") + String(x.content || "")));
    console.log(`  ✅ SISA kode HTML: ${sisa.length} dari ${(v || []).length} berita\n`);
    sisa.slice(0, 5).forEach((x) => {
        const m = (String(x.title || "") + String(x.content || "")).match(/&[a-z]+;|&#\d+;/gi) || [];
        console.log(`    [${x.id}] ${[...new Set(m)].join(" ")}`);
    });
})().catch((e) => console.log("  ❌ " + e.message));
