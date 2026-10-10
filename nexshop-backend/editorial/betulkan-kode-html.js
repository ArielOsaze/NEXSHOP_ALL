/*
  UBAH KODE HTML MENTAH JADI KARAKTER BIASA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "perhatiin copywriting jgn smpe ada anomali"

  MASALAH:
    156 dari 323 berita lama memuat KODE HTML MENTAH di judul/isi:
      &quot;   -> seharusnya "
      &#038;  -> seharusnya &
      &amp;   -> seharusnya &
      &nbsp;  -> seharusnya spasi
    Di halaman, kode itu tampil apa adanya sehingga terlihat seperti
    situs rusak -- persis yang diperingatkan pemilik toko.

  KENAPA INI AMAN (beda dengan 3 kesalahanku sebelumnya):
    Tiga kesalahan sebelumnya terjadi karena POLA REGEX LUAS yang MEMOTONG
    KALIMAT (pola kredit memotong kalimat sah, pola daftar terkait membuang
    paragraf sah). Skrip ini TIDAK memotong apa pun -- ia hanya mengubah
    KODE menjadi KARAKTER yang seharusnya. Panjang teks hampir tidak berubah,
    tidak ada kalimat yang hilang. Aman dan bisa diulang.

  PEMAKAIAN
    node betulkan-kode-html.js periksa   # lihat saja
    node betulkan-kode-html.js perbaiki  # jalankan
*/

const L = require("./lib-berita.js");

const MODE = process.argv[2] || "periksa";

// ── Penggantian yang AMAN: kode -> karakter ────────────────────────────
// Urutan penting: &amp; diproses TERAKHIR supaya "&amp;quot;" tidak
// berubah dua kali.
const GANTI = [
    [/&quot;|&#0?34;|&#x22;/gi, '"'],
    [/&#0?39;|&#x27;|&apos;/gi, "'"],
    [/&nbsp;|&#160;|&#xa0;/gi, " "],
    [/&lt;/gi, "<"],
    [/&gt;/gi, ">"],
    [/&hellip;|&#8230;/gi, "..."],
    [/&ndash;|&#8211;/gi, "\u2013"],
    [/&mdash;|&#8212;/gi, "\u2014"],
    [/&lsquo;|&#8216;/gi, "\u2018"],
    [/&rsquo;|&#8217;/gi, "\u2019"],
    [/&ldquo;|&#8220;/gi, "\u201C"],
    [/&rdquo;|&#8221;/gi, "\u201D"],
    [/&amp;|&#0?38;|&#x26;/gi, "&"],
    // Sisa kode angka umum: &#123; / &#x7B;
    [/&#(\d+);/g, (m, n) => {
        const kode = parseInt(n, 10);
        if (kode < 32 || kode > 0x2FFF) return m;   // jangan sentuh yang aneh
        return String.fromCharCode(kode);
    }],
    [/&#x([0-9a-f]{1,4});/gi, (m, n) => {
        const kode = parseInt(n, 16);
        if (kode < 32 || kode > 0x2FFF) return m;
        return String.fromCharCode(kode);
    }]
];

function betulkan(teks) {
    let t = String(teks || "");
    for (const [pola, ganti] of GANTI) {
        t = t.replace(pola, ganti);
    }
    return t;
}

(async () => {
    console.log(`\n  ═══ BETULKAN KODE HTML MENTAH (mode: ${MODE}) ═══\n`);

    const sb = L.db();
    const { data: a, error } = await sb.from("news_articles").select("id,title,content");
    if (error) { console.log("  ❌ " + error.message); return; }

    const POLA = /&quot;|&#0?34;|&amp;|&#0?38;|&nbsp;|&#160;|&lt;|&gt;|&#0?39;|&apos;|&hellip;|&#8230;|&ndash;|&#8211;|&mdash;|&#8212;|&lsquo;|&#8216;|&rsquo;|&#8217;|&ldquo;|&#8220;|&rdquo;|&#8221;|&#\d+;|&#x[0-9a-f]+;/i;

    const perlu = (a || []).filter((x) => POLA.test(String(x.title || "") + String(x.content || "")));
    console.log(`  total berita     : ${(a || []).length}`);
    console.log(`  memuat kode HTML : ${perlu.length}\n`);

    if (!perlu.length) {
        console.log(`  ✅ Tidak ada kode HTML mentah. Selesai.\n`);
        return;
    }

    // Tampilkan contoh
    console.log(`  ── contoh (5 pertama) ──`);
    for (const x of perlu.slice(0, 5)) {
        const judulLama = String(x.title || "");
        const judulBaru = betulkan(judulLama);
        const kode = (judulLama + String(x.content || "")).match(/&quot;|&#0?34;|&amp;|&#0?38;|&nbsp;|&#160;|&lt;|&gt;|&#0?39;|&apos;|&hellip;|&#\d+;/gi) || [];
        console.log(`    [${x.id}] kode: ${[...new Set(kode)].slice(0, 5).join(" ")}`);
        if (judulLama !== judulBaru) {
            console.log(`         judul lama: ${judulLama.slice(0, 58)}`);
            console.log(`         judul baru: ${judulBaru.slice(0, 58)}`);
        }
    }

    if (MODE !== "perbaiki") {
        console.log(`\n  (mode periksa -- tidak diubah)\n`);
        return;
    }

    // ── Perbaiki ───────────────────────────────────────────────────────
    console.log(`\n  ── MEMPERBAIKI ──\n`);
    let ok = 0, gagal = 0;
    let panjangSebelum = 0, panjangSesudah = 0;

    for (const x of perlu) {
        const judulBaru = betulkan(x.title);
        const isiBaru = betulkan(x.content);

        panjangSebelum += String(x.content || "").length;
        panjangSesudah += isiBaru.length;

        const { error: e } = await sb.from("news_articles")
            .update({ title: judulBaru, content: isiBaru })
            .eq("id", x.id);

        if (e) { console.log(`  ❌ [${x.id}] ${e.message.slice(0, 50)}`); gagal++; }
        else ok++;
    }

    console.log(`  berhasil diperbaiki : ${ok}`);
    console.log(`  gagal               : ${gagal}`);
    console.log(`  panjang isi sebelum : ${panjangSebelum}`);
    console.log(`  panjang isi sesudah : ${panjangSesudah}`);
    console.log(`  selisih             : ${panjangSesudah - panjangSebelum} karakter (harus kecil)\n`);

    // ── Verifikasi ulang ───────────────────────────────────────────────
    const { data: sesudah } = await sb.from("news_articles").select("id,title,content");
    const sisa = (sesudah || []).filter((x) => POLA.test(String(x.title || "") + String(x.content || "")));
    console.log(`  SISA kode HTML mentah: ${sisa.length}\n`);
    if (sisa.length) {
        sisa.slice(0, 5).forEach((x) => {
            const m = (String(x.title || "") + String(x.content || "")).match(/&quot;|&#0?34;|&amp;|&#0?38;|&nbsp;|&#160;|&lt;|&gt;|&#\d+;/gi) || [];
            console.log(`    [${x.id}] ${[...new Set(m)].slice(0, 6).join(" ")}`);
        });
    }
})().catch((e) => console.log("  ❌ " + e.message));
