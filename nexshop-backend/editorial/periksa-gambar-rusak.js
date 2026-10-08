/*
  PERIKSA 4 GAMBAR YANG RUSAK
  ═══════════════════════════════════════════════════════════════════════

  Diukur di browser: dari 21 gambar di halaman berita, 4 RUSAK.
  URL-nya (terpotong di layar):
    .../2019_SEA_Games_Esports_Tekken_7_MAS_vs_INA.jpg/1280px...
    .../IBM_Watson.PNG/1280px-IBM_Watson.PNG?utm_source=commo...
    .../2014_Modding_komputera_01.jpg/1280px-2014_Modding_kom...

  DUA KECURIGAAN yang diuji di sini:
    1. Ada parameter ?utm_source=... yang menempel di URL gambar.
       Kalau itu ikut tersimpan di database, Wikimedia menolaknya.
    2. Akhiran berkas .PNG (huruf besar) -- Wikimedia peka huruf besar-kecil.

  Skrip ini mengambil URL LENGKAP dari database, mengujinya satu per satu,
  lalu melaporkan mana yang benar-benar bisa dibuka.
*/

const lib = require("./lib-berita.js");
const https = require("https");

function ujiUrl(url) {
    return new Promise((selesai) => {
        const req = https.get(url, { headers: { "User-Agent": "Mozilla/5.0" }, timeout: 15000 }, (res) => {
            // Baca sedikit untuk memastikan isinya gambar, bukan halaman error
            let ukuran = 0;
            res.on("data", (c) => { ukuran += c.length; if (ukuran > 2000) res.destroy(); });
            res.on("close", () => selesai({ kode: res.statusCode, tipe: res.headers["content-type"] || "", ukuran }));
        });
        req.on("timeout", () => { req.destroy(); selesai({ kode: 0, tipe: "timeout", ukuran: 0 }); });
        req.on("error", (e) => selesai({ kode: 0, tipe: e.message.slice(0, 40), ukuran: 0 }));
    });
}

(async () => {
    const sb = lib.db();
    const { data: semua } = await sb.from("news_articles").select("id, title, image_url").not("image_url", "is", null);

    console.log(`\n  ═══ URL GAMBAR YANG MENCURIGAKAN ═══\n`);

    // Cari yang punya parameter query (kecurigaan utama)
    const adaQuery = semua.filter((b) => /[?&]/.test(b.image_url || ""));
    const hurufBesar = semua.filter((b) => /\.(PNG|JPG|JPEG|GIF)$/i.test((b.image_url || "").split("?")[0]) && /[A-Z]{2,}\./.test(b.image_url || ""));

    console.log(`    URL dengan parameter ?query : ${adaQuery.length}`);
    console.log(`    URL dengan .PNG huruf besar: ${hurufBesar.length}`);

    if (adaQuery.length) {
        console.log(`\n  ═══ URL YANG PUNYA PARAMETER (harus dibersihkan) ═══`);
        adaQuery.slice(0, 10).forEach((b) => {
            console.log(`    [${b.id}] ${b.title.slice(0, 44)}`);
            console.log(`       ${b.image_url.slice(0, 130)}`);
        });
    }

    // Uji SEMUA url, laporkan yang gagal
    console.log(`\n  ═══ UJI SEMUA ${semua.length} URL GAMBAR (mungkin perlu waktu) ═══\n`);
    const gagal = [];
    for (let i = 0; i < semua.length; i++) {
        const b = semua[i];
        const r = await ujiUrl(b.image_url);
        const oke = r.kode === 200 && /image\//.test(r.tipe);
        if (!oke) {
            gagal.push({ ...b, kode: r.kode, tipe: r.tipe });
            console.log(`    ❌ [${i + 1}/${semua.length}] HTTP ${r.kode} ${r.tipe.slice(0, 30)}`);
            console.log(`       ${b.title.slice(0, 52)}`);
            console.log(`       ${b.image_url.slice(0, 120)}`);
        }
        if ((i + 1) % 25 === 0) console.log(`    ... ${i + 1}/${semua.length} diuji, ${gagal.length} gagal`);
        await new Promise((r) => setTimeout(r, 250));
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`    diuji  : ${semua.length}`);
    console.log(`    gagal  : ${gagal.length}`);
    console.log(`    berhasil: ${semua.length - gagal.length}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
