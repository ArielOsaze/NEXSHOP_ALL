/*
  PERBAIKI FOTO YANG KOSONG — pakai pencocokan yang sudah diperbaiki
  ═══════════════════════════════════════════════════════════════════════

  MASALAH: batch pertama disimpan SEBELUM pencocokan foto diperbaiki,
  jadi 19 dari 20 berita tidak punya foto.

  Penyebabnya sudah diketahui: skor kecocokan waktu itu membandingkan nama
  berkas foto (berbahasa Inggris) dengan JUDUL berita (berbahasa Indonesia),
  sehingga hampir selalu nol. Sekarang skornya membandingkan nama berkas
  dengan KATA KUNCI pencarian -- dan itu berhasil (18 dari 19 dapat foto).

  Skrip ini mengisi foto HANYA untuk berita yang fotonya kosong.
  Yang sudah punya foto tidak disentuh.
*/

const lib = require("./lib-berita.js");

(async () => {
    const sb = lib.db();

    const { data: kosong } = await sb.from("news_articles")
        .select("id, title, category, excerpt")
        .is("image_url", null)
        .order("id");

    console.log(`\n  ═══ BERITA TANPA FOTO: ${kosong.length} ═══\n`);
    if (!kosong.length) { console.log("  ✅ tidak ada yang perlu diperbaiki\n"); return; }

    let berhasil = 0, gagal = 0;

    for (let i = 0; i < kosong.length; i++) {
        const b = kosong[i];
        const nomor = String(i + 1).padStart(3);

        const kataKunci = lib.kataKunciFoto(b.title + " " + (b.excerpt || ""), b.category);
        let foto = null;
        try {
            foto = await lib.cariFotoCocok(kataKunci, b.title);
        } catch (e) { /* lanjut */ }

        if (!foto) {
            gagal++;
            console.log(`    ❌ ${nomor}  ${b.title.slice(0, 48)}`);
            await new Promise((r) => setTimeout(r, 1200));
            continue;
        }

        const { error } = await sb.from("news_articles").update({
            image_url: foto.url.split("?")[0],
            image_credit: `${foto.kredit} · ${foto.lisensi} · Wikimedia Commons`
        }).eq("id", b.id);

        if (error) {
            gagal++;
            console.log(`    ❌ ${nomor}  ${error.message.slice(0, 44)}`);
        } else {
            berhasil++;
            console.log(`    ✅ ${nomor}  ${foto.kredit.slice(0, 20).padEnd(20)}  ${b.title.slice(0, 40)}`);
        }
        await new Promise((r) => setTimeout(r, 1300));
    }

    // Verifikasi
    const { data: semua } = await sb.from("news_articles").select("id, image_url");
    const punya = semua.filter((b) => b.image_url).length;

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     berhasil diisi : ${berhasil}`);
    console.log(`     gagal          : ${gagal}`);
    console.log(`     TOTAL punya foto: ${punya} / ${semua.length}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
