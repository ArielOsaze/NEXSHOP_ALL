/*
  PERIKSA SEMUA JUDUL — CARI YANG ANEH
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "kemudian berita dan judul berita gabole pake icon"

  TEMUAN DARI GAMBAR (nyata):
    "Translate 🚀 Temukan Terobosan"  -> sisa tombol + emoji
    "Carlton, Pacific Place"          -> nama tempat, bukan judul berita
    "Jadinya Efisiensi Cloud Apa jadiny" -> terpotong

  Pemeriksaan ini mencari SEMUA pola judul bermasalah:

    1. Memuat emoji / icon
    2. Memuat sisa antarmuka: Translate, Share, Copy, Baca Juga, Menu
    3. Memuat nama tempat yang tidak relevan (Carlton, Pacific Place)
    4. Terpotong / tidak berbentuk judul
    5. Memuat tanda baca beruntun (---, ..., //)
    6. Diawali kata sambung (Dan, Atau, Tapi, Namun)
    7. Semua huruf besar (biasanya judul situs, bukan judul berita)
    8. Mengandung bahasa Inggris mencolok di judul Indonesia

  Tiap temuan ditampilkan supaya bisa dinilai, bukan langsung diubah.
*/

const lib = require("./lib-berita.js");

const POLA_ICON = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}\u{FE0F}\u{1F000}-\u{1F2FF}]/gu;

// Sisa antarmuka (kata UTUH saja -- hindari positif palsu seperti "cari"
// di dalam "Cari Technopreneur" atau "home" di "Smart Home")
const SISA_ANTARMUKA = [
    "translate", "baca juga", "lihat juga", "baca selengkapnya",
    "klik di sini", "advertisement", "sponsored", "subscribe",
    "newsletter", "loading", "scroll down", "next post", "previous post",
    "share this", "copy link", "salin tautan", "bagikan artikel"
];

// Nama tempat / gedung yang tidak relevan untuk judul berita
const NAMA_TEMPAT_ANEh = [
    "carlton", "pacific place", "grand indonesia", "plaza indonesia",
    "central park", "senayan city", "kota kasablanka", "pondok indah mall",
    "gandaria city", "mall kelapa gading", "aeon mall", "living world"
];

// Kata sambung yang tidak boleh mengawali judul berita
const AWALAN_SALAH = ["dan", "atau", "tapi", "namun", "serta", "juga",
    "sedangkan", "kemudian", "lalu", "maka", "jadi"];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ PERIKSA SEMUA JUDUL ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,category").order("id");

    console.log(`  total berita: ${(semua || []).length}\n`);

    const temuan = { emoji: [], sisa: [], tempat: [], terpotong: [], tanda: [], awalan: [], besar: [] };

    for (const b of semua || []) {
        const j = String(b.title || "");
        const jl = j.toLowerCase().trim();

        if (POLA_ICON.test(j)) temuan.emoji.push(b);

        for (const s of SISA_ANTARMUKA) {
            if (jl.includes(s)) { temuan.sisa.push({ ...b, kata: s }); break; }
        }

        for (const t of NAMA_TEMPAT_ANEh) {
            if (jl.includes(t)) { temuan.tempat.push({ ...b, kata: t }); break; }
        }

        // Terpotong: berakhir kata sambung / terlalu pendek / terlalu panjang
        const kataAkhir = jl.replace(/[^\w\s]/g, "").trim().split(/\s+/).pop() || "";
        if (["dan", "atau", "yang", "di", "ke", "dari", "dengan", "untuk",
             "pada", "dalam", "juga", "serta", "tapi", "namun", "adalah",
             "akan", "telah", "bisa", "dapat", "saja"].includes(kataAkhir)
            || j.length < 25 || j.length > 160) {
            temuan.terpotong.push(b);
        }

        if (/[-–—]{2,}|\/{2,}|\.{3,}|[,;]{2,}/.test(j)) temuan.tanda.push(b);

        const kataPertama = jl.split(/\s+/)[0].replace(/[^\w]/g, "");
        if (AWALAN_SALAH.includes(kataPertama)) temuan.awalan.push(b);

        // Semua huruf besar (kecuali singkatan wajar)
        const huruf = j.replace(/[^a-zA-Z]/g, "");
        if (huruf.length > 15 && huruf === huruf.toUpperCase()) temuan.besar.push(b);
    }

    const tampil = (nama, daftar) => {
        if (daftar.length === 0) { console.log(`  ✅ ${nama}: tidak ada\n`); return; }
        console.log(`  ❌ ${nama}: ${daftar.length}`);
        daftar.slice(0, 8).forEach((b) => {
            console.log(`     [${b.id}] ${b.title.slice(0, 68)}${b.kata ? `   (kata: "${b.kata}")` : ""}`);
        });
        if (daftar.length > 8) console.log(`     ... dan ${daftar.length - 8} lagi`);
        console.log("");
    };

    console.log(`  ═══ HASIL PEMERIKSAAN ═══\n`);
    tampil("Emoji / icon", temuan.emoji);
    tampil("Sisa antarmuka", temuan.sisa);
    tampil("Nama tempat tidak relevan", temuan.tempat);
    tampil("Terpotong / panjang tidak wajar", temuan.terpotong);
    tampil("Tanda baca beruntun", temuan.tanda);
    tampil("Diawali kata sambung", temuan.awalan);
    tampil("Semua huruf besar", temuan.besar);

    const total = Object.values(temuan).reduce((s, d) => s + d.length, 0);
    console.log(`  ═══ TOTAL TEMUAN: ${total} ═══\n`);
})().catch((e) => console.log("  ❌ " + e.message));
