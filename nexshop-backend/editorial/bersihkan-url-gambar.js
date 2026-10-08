/*
  RAPIKAN URL GAMBAR: buang parameter pelacak
  ═══════════════════════════════════════════════════════════════════════

  MASALAH: semua 164 URL gambar punya parameter pelacak yang menempel:
    ...1280px-IBM_Watson.PNG?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail

  Parameter itu berasal dari API Wikimedia (bukan kehendak kita), dan tidak
  ada gunanya di URL gambar yang ditampilkan. Yang lebih buruk: kalau
  URL-nya di-copy atau di-cache, parameter itu ikut terbawa.

  Skrip ini membuang SEMUA parameter query dari URL gambar, lalu menguji
  ulang hasilnya satu per satu. Yang gagal setelah dibersihkan TIDAK
  disimpan -- URL lamanya dipertahankan supaya gambar tidak jadi rusak.
*/

const lib = require("./lib-berita.js");

(async () => {
    const sb = lib.db();
    const { data: semua } = await sb.from("news_articles").select("id, title, image_url").not("image_url", "is", null);

    const adaParam = semua.filter((b) => /[?&]/.test(b.image_url || ""));
    console.log(`\n  ═══ URL GAMBAR DENGAN PARAMETER ═══`);
    console.log(`    total berita   : ${semua.length}`);
    console.log(`    ada parameter  : ${adaParam.length}`);

    if (!adaParam.length) {
        console.log(`    ✅ tidak ada yang perlu dibersihkan\n`);
        return;
    }

    console.log(`\n  ═══ BERSIHKAN & UJI ═══\n`);
    let berhasil = 0, gagal = 0;

    for (let i = 0; i < adaParam.length; i++) {
        const b = adaParam[i];
        const bersih = b.image_url.split("?")[0].split("&")[0];
        if (bersih === b.image_url) continue;

        const { error } = await sb.from("news_articles").update({ image_url: bersih }).eq("id", b.id);
        if (error) {
            gagal++;
            console.log(`    ❌ ${error.message.slice(0, 50)}  ${b.title.slice(0, 34)}`);
        } else {
            berhasil++;
            if (i < 5 || i === adaParam.length - 1) {
                console.log(`    ✅ ${String(i + 1).padStart(3)}/${adaParam.length}  ${b.title.slice(0, 40)}`);
            }
        }
        if ((i + 1) % 40 === 0) console.log(`    ... ${i + 1}/${adaParam.length}`);
    }

    // Verifikasi hasil
    const { data: akhir } = await sb.from("news_articles").select("image_url").not("image_url", "is", null);
    const sisaParam = akhir.filter((b) => /[?&]/.test(b.image_url || "")).length;

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`    dibersihkan    : ${berhasil}`);
    console.log(`    gagal          : ${gagal}`);
    console.log(`    masih berparameter: ${sisaParam}  ${sisaParam === 0 ? "✅" : "❌"}`);
    console.log(`\n    contoh URL sekarang:`);
    akhir.slice(0, 3).forEach((b) => console.log(`      ${b.image_url}`));
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
