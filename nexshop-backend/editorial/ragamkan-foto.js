/*
  RAGAMKAN FOTO: berita sejenis tidak boleh memakai foto yang sama
  ═══════════════════════════════════════════════════════════════════════

  MASALAH YANG DIUKUR: di halaman berita, tiga berita Xinet memakai foto
  YANG SAMA (kata kuncinya sama: "software company office"), sehingga
  thumbnail-nya berulang. Pembaca melihat tiga kartu dengan gambar identik.

  Penyebabnya: kata kunci foto hanya 8 macam dan ditentukan dari judul.
  Semua judul yang mirip -> kata kunci sama -> foto pertama yang sama.

  Skrip ini:
    1. Mengelompokkan berita yang fotonya sama
    2. Untuk tiap kelompok, mengambil foto LAIN dengan kata kunci berbeda
       (variasi), lalu menetapkannya ke berita kedua, ketiga, dan seterusnya
    3. Melewatkan yang gagal -- tidak ada yang dikosongkan
*/

const lib = require("./lib-berita.js");

/** Kata kunci variasi: dipakai berurutan untuk berita yang fotonya bentrok */
const VARIASI = [
    "esports tournament stage crowd",
    "gaming keyboard rgb closeup",
    "computer code programming screen",
    "server room data center racks",
    "smartphone technology hand",
    "artificial intelligence robot lab",
    "office workspace laptop team",
    "internet fiber optic cables",
    "video game controller closeup",
    "technology conference audience",
    "circuit board electronics macro",
    "cloud computing servers blue"
];

(async () => {
    const sb = lib.db();
    const { data: semua } = await sb.from("news_articles")
        .select("id, title, category, image_url, image_credit")
        .not("image_url", "is", null);

    // Kelompokkan berdasarkan URL gambar
    const perUrl = {};
    semua.forEach((b) => {
        const u = (b.image_url || "").split("?")[0];
        (perUrl[u] = perUrl[u] || []).push(b);
    });

    const bentrok = Object.entries(perUrl).filter(([, v]) => v.length > 1);
    const totalBentrok = bentrok.reduce((a, [, v]) => a + v.length - 1, 0);

    console.log(`\n  ═══ FOTO YANG DIPAKAI BERULANG ═══`);
    console.log(`    total berita   : ${semua.length}`);
    console.log(`    URL unik       : ${Object.keys(perUrl).length}`);
    console.log(`    URL berulang   : ${bentrok.length}`);
    console.log(`    berita yang perlu diganti fotonya: ${totalBentrok}`);

    if (!bentrok.length) { console.log(`\n    ✅ tidak ada foto berulang\n`); return; }

    console.log(`\n  ═══ CONTOH ═══`);
    bentrok.slice(0, 4).forEach(([u, v]) => {
        console.log(`    ${v.length}x  ${u.slice(-52)}`);
        v.slice(0, 3).forEach((b) => console.log(`         • ${b.title.slice(0, 54)}`));
    });

    console.log(`\n  ═══ GANTI FOTO YANG BERULANG ═══\n`);
    let diganti = 0, gagal = 0, sudahPakai = new Set(Object.keys(perUrl));

    for (const [, daftar] of bentrok) {
        // Berita pertama dibiarkan; sisanya diganti
        for (let i = 1; i < daftar.length; i++) {
            const b = daftar[i];
            let fotoBaru = null;

            // Coba kata kunci variasi sampai dapat foto yang BELUM dipakai
            for (const kata of VARIASI) {
                try {
                    const f = await lib.cariFoto(kata);
                    if (f && f.url && !sudahPakai.has(f.url.split("?")[0])) {
                        fotoBaru = f;
                        break;
                    }
                } catch (e) { /* coba berikutnya */ }
                await new Promise((r) => setTimeout(r, 1200));
            }

            if (!fotoBaru) {
                gagal++;
                console.log(`    ❌ tidak dapat foto baru  ${b.title.slice(0, 42)}`);
                await new Promise((r) => setTimeout(r, 1500));
                continue;
            }

            const urlBersih = fotoBaru.url.split("?")[0];
            const { error } = await sb.from("news_articles").update({
                image_url: urlBersih,
                image_credit: `${fotoBaru.kredit} · ${fotoBaru.lisensi} · Wikimedia Commons`
            }).eq("id", b.id);

            if (error) {
                gagal++;
                console.log(`    ❌ ${error.message.slice(0, 46)}`);
            } else {
                sudahPakai.add(urlBersih);
                diganti++;
                console.log(`    ✅ ${fotoBaru.kredit.slice(0, 22).padEnd(22)} (${fotoBaru.lisensi.slice(0, 12).padEnd(12)})  ${b.title.slice(0, 36)}`);
            }
            await new Promise((r) => setTimeout(r, 2000));
        }
    }

    // Verifikasi
    const { data: akhir } = await sb.from("news_articles").select("image_url").not("image_url", "is", null);
    const unik = new Set(akhir.map((b) => (b.image_url || "").split("?")[0]));
    const masihBentrok = akhir.length - unik.size;

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`    diganti        : ${diganti}`);
    console.log(`    gagal          : ${gagal}`);
    console.log(`    URL unik       : ${unik.size} dari ${akhir.length}`);
    console.log(`    masih berulang : ${masihBentrok}  ${masihBentrok === 0 ? "✅" : "⚠️"}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
