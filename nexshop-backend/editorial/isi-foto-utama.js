/*
  ISI FOTO UTAMA UNTUK BERITA YANG BELUM PUNYA FOTO
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "masih banyak foto yg ga tampil dan thumbnail foto berita gada"
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"

  MASALAH TERUKUR:
    Dari 307 berita, 145 TIDAK punya foto utama (image_url kosong).
    Akibatnya thumbnail di daftar berita KOSONG, dan halaman artikel
    tidak menampilkan gambar utama.

  CARA PERBAIKAN:
    Memakai lib-foto-nyambung.js -- pencocokan yang SUDAH TERBUKTI:
      - Jalur 1: kata kunci dari topik berita
      - Jalur 2: kata kunci dari judul berita itu sendiri (nama diri)
      - Kata kunci WAJIB cocok di NAMA BERKAS foto (bukan cuma deskripsi)
      - Kata kunci cocok KATA UTUH ("ai" tidak boleh cocok ke "naik")
      - Hanya lisensi bebas (CC / Public Domain) dengan pemilik jelas
      - URL dibersihkan dari parameter pelacak

  PENGAMAN (pelajaran sesi ini):
    - Pendaftar foto GLOBAL: satu foto hanya boleh dipakai SEKALI.
    - Kalau tidak ada foto yang benar-benar nyambung: berita DIBIARKAN
      tanpa foto (lebih baik tanpa foto daripada foto melenceng).
    - Foto yang baru dipakai dicatat, supaya tidak kembar.

  Proses berjalan lambat (jeda 700ms) supaya tidak dibanjiri Wikimedia.
*/

const fs = require("fs");
const lib = require("./lib-berita.js");
const foto = require("./lib-foto-nyambung.js");

/** Nama berkas dari URL (kunci anti-kembar). */
function namaBerkas(url) {
    try {
        return decodeURIComponent(String(url).split("?")[0].split("/").pop() || "")
            .replace(/^\d+px-/, "").replace(/\.(jpg|jpeg|png|webp)$/i, "")
            .replace(/[-_ ]+/g, " ").toLowerCase().trim();
    } catch (e) { return ""; }
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ ISI FOTO UNTUK BERITA YANG BELUM PUNYA FOTO ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,image_url,image_credit,image_alt").order("id");

    const arr = semua || [];

    // ── Kumpulkan SEMUA foto yang sudah dipakai (utama + sisipan) ──
    const dipakai = new Set();

    for (const b of arr) {
        if (b.image_url) {
            const n = namaBerkas(b.image_url);
            if (n) dipakai.add(n);
        }
        for (const m of String(b.content || "").matchAll(/<figure[\s\S]*?<\/figure>/g)) {
            const src = (m[0].match(/<img[^>]+src="([^"]+)"/) || [])[1];
            if (src) {
                const n = namaBerkas(src);
                if (n) dipakai.add(n);
            }
        }
    }

    const tanpaFoto = arr.filter((b) => !b.image_url);
    console.log(`  berita tanpa foto utama : ${tanpaFoto.length}`);
    console.log(`  foto sudah dipakai      : ${dipakai.size}\n`);

    let terisi = 0, tidakAda = 0, gagal = 0;
    const gagalDaftar = [];

    for (const b of tanpaFoto) {
        const kandidat = await foto.cariFoto(b.title, String(b.content || "").slice(0, 800), { maks: 6, minSkor: 2 })
            .catch(() => []);

        let terpakai = null;

        for (const k of kandidat || []) {
            const n = namaBerkas(k.url);
            if (!n || dipakai.has(n)) continue;
            terpakai = k;
            break;
        }

        if (!terpakai) {
            tidakAda++;
            console.log(`  ○ [${b.id}] tidak ada foto nyambung -- dibiarkan tanpa foto  (${b.title.slice(0, 40)})`);
            await new Promise((r) => setTimeout(r, 700));
            continue;
        }

        const n = namaBerkas(terpakai.url);
        const kredit = `${terpakai.kredit || "NexShop Editorial"}${terpakai.lisensi ? " / " + terpakai.lisensi : ""}`;

        const { error } = await sb.from("news_articles").update({
            image_url: terpakai.url,
            image_credit: kredit,
            image_alt: b.title.slice(0, 120)
        }).eq("id", b.id);

        if (error) {
            gagal++;
            gagalDaftar.push({ id: b.id, sebab: error.message });
            console.log(`  ❌ [${b.id}] ${error.message}`);
        } else {
            terisi++;
            dipakai.add(n);
            console.log(`  ✅ [${b.id}] ${n.slice(0, 48)}  (${b.title.slice(0, 34)})`);
        }

        await new Promise((r) => setTimeout(r, 700));
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     foto terisi     : ${terisi}`);
    console.log(`     tidak ada cocok : ${tidakAda}`);
    console.log(`     gagal           : ${gagal}`);
    if (gagalDaftar.length) {
        console.log(`\n     yang gagal:`);
        gagalDaftar.slice(0, 10).forEach((g) => console.log(`       [${g.id}] ${g.sebab}`));
    }
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
