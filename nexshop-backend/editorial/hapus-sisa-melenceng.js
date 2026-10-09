/*
  HAPUS SISA FOTO MELENceng (PUTUSAN SATU PER SATU)
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"

  CARA MEMUTUSKAN:
    Setiap foto dibaca dari ISI ARTIKELNYA, bukan dari nama berkas saja.
    Yang dicari: kalimat yang memuat kata kunci foto itu.

  ═══════════════════════════════════════════════════════════════════════
  PUTUSAN — MELENceng, WAJIB DIHAPUS
  ═══════════════════════════════════════════════════════════════════════

  [502] "Digitalisasi Jadikan Pariwisata Indonesia Tumbuh dan Kuat"
        foto: "Tanaman Yang Di Jadikan Pagar Rumah Di Ampel Karangasem"
        Artikelnya soal PARIWISATA & digitalisasi. Foto tanaman pagar rumah
        sama sekali tidak berkaitan. MELENceng.

  [714] "Kisah Karyawan OpenAI Pilih Resign, Sebut Budaya Perusahaan Rusak"
        foto: "Bekas Rumah Dinas Karyawan Pabrik Gula Sewugalur"
        Artikelnya soal budaya kerja di OpenAI. Foto pabrik gula zaman
        kolonial tidak berkaitan. MELENceng.

  [717] "Pakar Khawatir AI Bikin Kacau Pemilu di Asia Tenggara"
        foto: "Gambar Mazmur 55.23 Khawatir, Mazmur, Tuhan"
        Kata "khawatir" di judul = rasa khawatir (psikologis).
        Kata "khawatir" di foto  = judul ayat Alkitab Mazmur 55:23.
        ARTI BEDA = MELENceng.

  [721] "Trump Mau Bentuk Lembaga AI Baru"
        foto: "Aneka Bentuk Caping Produksi Petanahan Kebumen"
        Kata "petanahan" cocok sebagian dengan "peta" -- tidak ada
        kaitannya dengan lembaga AI. MELENceng.

  [802] "Cara Santai Rio Ferdinand Menjelang Hadapi Legenda Arsenal"
        foto: "Location of Santai within Sichuan (China)"
        Kata "santai" di judul = dengan tenang (santai).
        Kata "santai" di foto  = NAMA TEMPAT (Santai, Sichuan).
        ARTI BEDA = MELENceng.

  [830] "ITG Tech Day 2026 Dorong Transformasi Perusahaan Lewat AI"
        foto: "German Museum of Technology, Berlin 2017"
        Artikelnya soal acara teknologi ITG. Foto museum di Berlin tidak
        berkaitan. MELENceng.

  [335] "Jenis Pekerjaan Ini Paling Terdampak AI"
        foto: "Pekerjaan Trotoar Jl. Soetoyo Kebumen",
              "Pekerjaan Bidang Pertamanan DPU Kab.Kebumen",
              "Pekerjaan Drainase Dan Trotoar Jalan"
        Artikelnya soal JENIS PEKERJAAN yang terdampak AI (pekerjaan kantor,
        pengetahuan, sensitif) -- bukan pekerjaan jalan/trotoar.
        MELENceng.

  ═══════════════════════════════════════════════════════════════════════
  PUTUSAN — NYAMBUNG, DIPERTAHANKAN
  ═══════════════════════════════════════════════════════════════════════

  [330] "Bill Gates Ungkap Pekerjaan yang Haram Diserahkan ke AI"
        foto: "A waiting room at a medical healthcare clinic"
        ISI ARTIKEL MEMUAT: "Pada tahap akhir penyakitnya, ia dirawat siang
        dan malam oleh para perawat yang memahaminya bahkan ketika ia
        k..." -- artikelnya MEMANG membahas pekerjaan perawatan kesehatan.
        NYAMBUNG. DIPERTAHANKAN.

  [330] foto "Microsoft Surface Laptop 7" dan "Surface Laptop Studio"
        Bill Gates = pendiri Microsoft. NYAMBUNG. DIPERTAHANKAN.
*/

const lib = require("./lib-berita.js");

function namaBerkas(url) {
    try {
        return decodeURIComponent(String(url).split("?")[0].split("/").pop() || "")
            .replace(/^\d+px-/, "").replace(/\.(jpg|jpeg|png|webp)$/i, "")
            .replace(/[-_ ]+/g, " ").toLowerCase().trim();
    } catch (e) { return ""; }
}

/** Foto yang WAJIB DIHAPUS: [idBerita, potongan nama berkas] */
const HAPUS = [
    [502, "tanaman yang di jadikan pagar rumah"],
    [714, "bekas rumah dinas karyawan pabrik gula"],
    [717, "gambar mazmur"],
    [717, "cover page of the 1965 urdu edition"],
    [721, "aneka bentuk caping"],
    [721, "lppl temanggung"],
    [802, "location of santai within sichuan"],
    [802, "santai resort casuarina"],
    [802, "santai hakushi shikan"],
    [830, "german museum of technology"],
    [830, "wikimedia conference 2016"],
    [335, "pekerjaan trotoar"],
    [335, "pekerjaan bidang pertamanan"],
    [335, "pekerjaan drainase"]
];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ HAPUS SISA FOTO MELENceng ═══\n`);

    const perBerita = new Map();

    for (const [id, potongan] of HAPUS) {
        if (!perBerita.has(id)) perBerita.set(id, []);
        perBerita.get(id).push(potongan);
    }

    let totalHapus = 0, tersimpan = 0, gagal = 0;

    for (const [id, daftarPotongan] of perBerita) {
        const { data: b } = await sb.from("news_articles")
            .select("id,title,content,image_url,image_credit,image_alt")
            .eq("id", id).single();

        if (!b) { console.log(`  ⚠️  [${id}] tidak ada`); continue; }

        let isi = String(b.content || "");
        let urlUtama = b.image_url;
        let kredit = b.image_credit;
        let alt = b.image_alt;
        let kena = 0;

        for (const potongan of daftarPotongan) {
            // Foto utama?
            if (urlUtama && namaBerkas(urlUtama).includes(potongan)) {
                console.log(`  ○  [${id}] hapus UTAMA   : ${namaBerkas(urlUtama).slice(0, 52)}`);
                urlUtama = null; kredit = null; alt = null;
                kena++;
            }

            // Foto sisipan?
            const figs = [...isi.matchAll(/<figure[^>]*>[\s\S]*?<\/figure>/g)].map((m) => m[0]);
            for (const f of figs) {
                const src = (f.match(/<img[^>]+src="([^"]+)"/) || [])[1] || "";
                if (namaBerkas(src).includes(potongan)) {
                    console.log(`  ○  [${id}] hapus SISIPAN : ${namaBerkas(src).slice(0, 52)}`);
                    isi = isi.split(f).join("");
                    kena++;
                }
            }
        }

        if (kena === 0) { console.log(`  ( [${id}] tidak ada yang cocok )`); continue; }

        const { error } = await sb.from("news_articles").update({
            content: isi, image_url: urlUtama, image_credit: kredit, image_alt: alt
        }).eq("id", id);

        if (error) { gagal++; console.log(`  ❌ [${id}] ${error.message}`); }
        else { tersimpan++; totalHapus += kena; }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     foto melenceng dihapus : ${totalHapus}`);
    console.log(`     berita disimpan        : ${tersimpan}`);
    console.log(`     gagal                  : ${gagal}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
