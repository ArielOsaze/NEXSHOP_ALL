/*
  PERBAIKI KALIMAT KEMBAR ANTAR BERITA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "smua konten hanya original"

  MASALAH:
    79 kalimat NARASI muncul di 2+ berita berbeda. Contoh:
      berita 319,320: "Perluasan jaringan 5G Telkomsel terus dilakukan..."
      berita 324,356: "Menyikapi tantangan daya beli saat ini, HONOR..."
      berita 326,366: "Didukung chip A20 Pro, iPhone 18 Pro dan..."

    Sebabnya: beberapa berita membahas topik yang sama (banyak berita
    tentang iPhone 18 Pro, HONOR, Telkomsel 5G), dan sumbernya memuat
    kalimat yang sama.

  CARA PERBAIKAN (hati-hati, dari pelajaran 3 kesalahan sebelumnya):
    Untuk setiap kalimat kembar:
      1. Berita dengan id LEBIH KECIL dipertahankan (dia yang lebih dulu).
      2. Di berita dengan id LEBIH BESAR, kalimat itu DITULIS ULANG
         memakai lib-tulis-ulang3 (restrukturisasi + proteksi nama diri).
      3. Hasil tulis ulang WAJIB berbeda minimal 15% dari aslinya.
         Kalau tidak berbeda, kalimat itu DIHAPUS -- tapi hanya kalau
         panjang berita masih >= 1500 setelah dihapus.
      4. Kalau dua-duanya tidak bisa, berita DIBIARKAN dan dilaporkan.

  PENGAMAN:
    - Nama diri dilindungi oleh lib-tulis-ulang3 (sudah terbukti).
    - Kalau hasil tulis ulang malah rusak (mis. kalimat jadi aneh),
      lebih baik DIHAPUS daripada dibiarkan kembar.
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");
const ulang = require("./lib-tulis-ulang3.js");

/** Kunci pembanding kalimat. */
function kunci(s) {
    return s.slice(0, 60).toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ PERBAIKI KALIMAT KEMBAR ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content").order("id");

    const arr = semua || [];

    // ── Peta kalimat -> daftar berita ──
    const peta = new Map();
    for (const b of arr) {
        for (const m of String(b.content || "").matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)) {
            const p = m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
            if (/diolah dari|ditulis ulang oleh NexShop/i.test(p)) continue;

            for (const k of p.split(/(?<=[.!?])\s+/)) {
                const s = k.trim();
                if (s.length < 70) continue;
                const inti = kunci(s);
                if (inti.length < 45) continue;
                if (!peta.has(inti)) peta.set(inti, { teks: s, ids: [] });
                const x = peta.get(inti);
                if (!x.ids.includes(b.id)) x.ids.push(b.id);
            }
        }
    }

    const kembar = [...peta.values()].filter((x) => x.ids.length > 1);
    console.log(`  kalimat kembar: ${kembar.length}\n`);

    if (kembar.length === 0) {
        console.log(`  ✅ TIDAK ADA\n`);
        return;
    }

    // ── Kelompokkan per berita (yang harus diubah = id terbesar) ──
    const perBerita = new Map();

    for (const x of kembar) {
        const urut = [...x.ids].sort((a, b) => a - b);
        // Semua kecuali yang pertama harus diubah
        for (let i = 1; i < urut.length; i++) {
            const id = urut[i];
            if (!perBerita.has(id)) perBerita.set(id, []);
            perBerita.get(id).push(x.teks);
        }
    }

    console.log(`  berita yang perlu diubah: ${perBerita.size}\n`);

    let ditulisUlang = 0, dihapus = 0, dilewati = 0;
    const gagalDaftar = [];

    for (const [id, daftar] of perBerita) {
        const b = arr.find((x) => x.id === id);
        if (!b) continue;

        let isi = String(b.content || "");
        const panjangAwal = format.panjangTeks(isi);
        let ubah = 0;

        for (const teksKembar of daftar) {
            if (!isi.includes(teksKembar)) continue;

            // ── Coba tulis ulang ──
            const baru = ulang.tulisUlangParagraf(teksKembar);
            const beda = ulang.ukurPerbedaan(teksKembar, baru);

            if (baru && beda >= 0.15 && baru.length > 50) {
                isi = isi.split(teksKembar).join(baru);
                ditulisUlang++;
                ubah++;
            } else {
                // ── Tidak bisa ditulis ulang -> hapus (kalau masih cukup panjang) ──
                const panjangKalauHapus = format.panjangTeks(isi.split(teksKembar).join(" "));
                if (panjangKalauHapus >= 1500) {
                    isi = isi.split(teksKembar).join(" ");
                    dihapus++;
                    ubah++;
                } else {
                    dilewati++;
                }
            }
        }

        if (ubah === 0) continue;

        isi = isi.replace(/\s{2,}/g, " ").replace(/<p>\s*<\/p>/g, "").replace(/\n{3,}/g, "\n\n").trim();
        const panjangBaru = format.panjangTeks(isi);

        if (panjangBaru < 1500) {
            dilewati++;
            gagalDaftar.push({ id, sebab: `jadi ${panjangBaru} kar` });
            continue;
        }

        const { error } = await sb.from("news_articles").update({ content: isi }).eq("id", id);
        if (error) { gagalDaftar.push({ id, sebab: error.message }); console.log(`  ❌ [${id}] ${error.message}`); }
        else console.log(`  ✅ [${id}] ${ubah} kalimat diubah, ${panjangAwal} -> ${panjangBaru}  (${b.title.slice(0, 36)})`);
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     ditulis ulang : ${ditulisUlang}`);
    console.log(`     dihapus       : ${dihapus}`);
    console.log(`     dilewati      : ${dilewati}`);
    if (gagalDaftar.length) {
        console.log(`\n     yang belum:`);
        gagalDaftar.slice(0, 15).forEach((g) => console.log(`       [${g.id}] ${g.sebab}`));
    }
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
