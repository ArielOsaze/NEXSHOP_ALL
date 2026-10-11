/*
  PERIKSA HASIL KLASIFIKASI — beberapa contoh kunci
  ═══════════════════════════════════════════════════════════════════════

  Memastikan kategori yang diusulkan masuk akal pada berita-berita yang
  paling mudah dinilai sendiri oleh manusia (Gaza, IHSG, MPL, MotoGP).
*/

const L = require("./lib-berita.js");
const fs = require("fs");

// Ambil fungsi klasifikasi dari berkas utama tanpa menjalankannya
const isi = fs.readFileSync(__dirname + "/klasifikasi-skor.js", "utf8");
const potong = isi.slice(0, isi.indexOf("(async () =>"));
const modul = { exports: {} };
new Function("module", "require", potong + "\nmodule.exports = { klasifikasi };")(modul, require);
const { klasifikasi } = modul.exports;

(async () => {
    const sb = L.db();
    const { data } = await sb
        .from("news_articles")
        .select("id, title, category")
        .eq("status", "published");

    const cari = [
        "Gencatan Senjata",
        "IHSG",
        "Ranking FIFA",
        "Bagnaia",
        "MPL ID",
        "Nobel",
        "BYD",
        "Indosat",
        "Mukbang",
        "Prabowo",
        "Persib",
        "iPhone"
    ];

    console.log(`\n  ═══ CONTOH HASIL KLASIFIKASI ═══\n`);

    for (const kata of cari) {
        const cocok = (data || []).filter((x) => new RegExp(kata, "i").test(x.title || ""));
        if (!cocok.length) { console.log(`  (tidak ada judul memuat "${kata}")`); continue; }
        const x = cocok[0];
        const baru = klasifikasi(x.title, x.category) || x.category;
        const tanda = baru === x.category ? "  " : "->";
        console.log(`  ${tanda} [${x.id}] ${String(x.title).slice(0, 54)}`);
        console.log(`      ${x.category}${baru !== x.category ? ` -> ${baru}` : " (tetap)"}`);
    }
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
