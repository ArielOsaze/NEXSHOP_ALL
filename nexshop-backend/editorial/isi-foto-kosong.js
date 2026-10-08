/*
  ISI FOTO YANG MASIH KOSONG
  ═══════════════════════════════════════════════════════════════════════

  MASALAH: dari 171 berita, 101 tidak punya foto. Padahal pemilik toko
  minta SEMUA berita pakai foto asli.

  PENYEBAB (diukur, bukan ditebak): kata kunci fotonya benar -- 9 dari 9
  diuji berhasil. Yang membuat gagal adalah Wikimedia membatasi permintaan
  kalau terlalu cepat (permintaan berturut-turut dengan jeda 1,2 detik).
  Jadi solusinya: jeda lebih longgar + coba ulang kalau gagal.

  Skrip ini HANYA mengisi yang kosong. Yang sudah punya foto tidak disentuh.
*/

const lib = require("./lib-berita.js");

function tunggu(ms) { return new Promise((r) => setTimeout(r, ms)); }

/** Cari foto dengan coba-ulang: makin lama makin longgar jedanya */
async function cariFotoTahan(kata, { coba = 4 } = {}) {
    for (let i = 0; i < coba; i++) {
        try {
            const f = await lib.cariFoto(kata);
            if (f && f.url) return f;
        } catch (e) { /* coba lagi */ }
        await tunggu(1500 * (i + 1));      // 1,5s · 3s · 4,5s
    }
    return null;
}

/** Kata kunci cadangan: kalau yang utama tidak ketemu, coba yang lebih umum */
const CADANGAN = [
    "technology computer",
    "esports gaming tournament",
    "computer server data center",
    "internet network technology"
];

(async () => {
    const sb = lib.db();

    const { data: semua, error } = await sb.from("news_articles")
        .select("id, title, category, image_url");
    if (error) { console.log("  ❌ " + error.message); return; }

    const kosong = semua.filter((b) => !b.image_url || !b.image_url.startsWith("http"));
    console.log(`\n  ═══ ISI FOTO YANG KOSONG ═══`);
    console.log(`    total berita : ${semua.length}`);
    console.log(`    tanpa foto   : ${kosong.length}`);
    console.log(`    jeda 2,5 detik per berita (supaya Wikimedia tidak membatasi)\n`);

    let berhasil = 0, gagal = 0;
    const gagalDaftar = [];

    for (let i = 0; i < kosong.length; i++) {
        const b = kosong[i];
        const kataUtama = lib.kataKunciFoto(b.title, b.category);

        // Coba kata kunci utama, lalu cadangan
        let foto = await cariFotoTahan(kataUtama);
        if (!foto) {
            for (const cad of CADANGAN) {
                foto = await cariFotoTahan(cad, { coba: 2 });
                if (foto) break;
                await tunggu(800);
            }
        }

        if (foto) {
            const kredit = `${foto.kredit} · ${foto.lisensi} · Wikimedia Commons`;
            const { error: e1 } = await sb.from("news_articles")
                .update({ image_url: foto.url, image_credit: kredit })
                .eq("id", b.id);
            if (e1) {
                gagal++; gagalDaftar.push(b.title.slice(0, 45) + " — " + e1.message.slice(0, 40));
                console.log(`    ❌ ${String(i + 1).padStart(3)}/${kosong.length}  simpan gagal: ${e1.message.slice(0, 40)}`);
            } else {
                berhasil++;
                console.log(`    ✅ ${String(i + 1).padStart(3)}/${kosong.length}  ${foto.kredit.slice(0, 26).padEnd(26)} (${foto.lisensi.slice(0, 14)})  ${b.title.slice(0, 34)}`);
            }
        } else {
            gagal++; gagalDaftar.push(b.title.slice(0, 45));
            console.log(`    ❌ ${String(i + 1).padStart(3)}/${kosong.length}  tidak ketemu foto  ${b.title.slice(0, 40)}`);
        }

        await tunggu(2500);
    }

    const { data: akhir } = await sb.from("news_articles").select("id, image_url");
    const punyaFoto = akhir.filter((b) => b.image_url && b.image_url.startsWith("http")).length;

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`    berhasil diisi : ${berhasil}`);
    console.log(`    gagal          : ${gagal}`);
    console.log(`    TOTAL punya foto: ${punyaFoto} / ${akhir.length}`);
    if (gagalDaftar.length) {
        console.log(`\n    yang masih kosong:`);
        gagalDaftar.slice(0, 10).forEach((t) => console.log(`      • ${t}`));
    }
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
