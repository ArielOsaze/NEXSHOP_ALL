/*
  BERSIHKAN KONTAMINASI DARI PERBAIKAN "BERITA SEJENIS"
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "smua konten hanya original"

  KESALAHAN SAYA:
    Saat memperbaiki 5 berita pendek, saya mengambil kalimat dari BERITA LAIN
    di kategori yang sama. Itu membuat berita memuat isi yang BUKAN miliknya.

  BUKTI NYATA:
    [518] "IHSG Ditutup Naik 1,04%, Ada Crossing Jumbo di Saham VICI..."
          memuat kalimat:
          "Dilansir dari situs resmi GRAB, fitur keselamatan GRAB mencakup
           verifikasi identitas pengemudi, berbagi perjalanan..."
          -> itu isi berita TRANSPORTASI ONLINE, bukan berita SAHAM.

    Berita 518 sumbernya Katadata (bursa/saham), tapi memuat kalimat tentang
    Grab. Jelas kontaminasi.

  CARA PERBAIKAN:
    Buang paragraf yang memuat kalimat kontaminasi dari berita PENERIMA.
    Berita sumbernya (315, 415, dll) TIDAK disentuh -- kalimat itu memang
    milik mereka.

  Berita penerima (yang saya beri salinan): 415, 356, 482, 518, 808
  Tapi ternyata kontaminasi juga masuk ke berita lain -- jadi dicari dengan
  cara yang lebih tepat: paragraf yang memuat kata kunci yang TIDAK ADA
  hubungannya dengan judul berita.
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

/**
 * Kata kunci kontaminasi: [kata di paragraf, harus ada di judul/isi berita?]
 * Kalau paragraf memuat kata pertama TAPI judul berita tidak memuat kata
 * kedua, paragraf itu kemungkinan kontaminasi.
 */
const PASANGAN = [
    { paragraf: "Grab", judul: ["Grab", "transportasi", "ojol", "ojek", "perjalanan", "pengemudi", "kurir"] },
    { paragraf: "Xinet", judul: ["Xinet", "NexShop", "produk digital"] },
    { paragraf: "Bitdefender", judul: ["Bitdefender", "antivirus", "keamanan", "siber", "malware"] },
    { paragraf: "OpenAI", judul: ["OpenAI", "Altman", "AI", "kecerdasan", "GPT", "ChatGPT"] },
    { paragraf: "Anthropic", judul: ["Anthropic", "Claude", "AI", "kecerdasan"] },
    { paragraf: "Telkomsel", judul: ["Telkomsel", "5G", "seluler", "jaringan", "Indosat"] },
    { paragraf: "IHSG", judul: ["IHSG", "saham", "bursa", "indeks", "BEI", "VICI", "DOOH"] },
    { paragraf: "IPhone", judul: ["iPhone", "Apple", "iBox", "ponsel", "smartphone"] },
    { paragraf: "Samsung", judul: ["Samsung", "Galaxy", "ponsel", "smartphone"] },
    { paragraf: "MLBB", judul: ["MLBB", "Mobile Legends", "MPL", "Moonton", "esport"] }
];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ BERSIHKAN KONTAMINASI ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content").order("id");

    const arr = semua || [];
    let totalDibuang = 0, totalBerita = 0;

    for (const b of arr) {
        const isi = String(b.content || "");
        const judulIsi = (b.title + " " + isi.slice(0, 800)).toLowerCase();

        const paras = [...isi.matchAll(/<p[^>]*>[\s\S]*?<\/p>/g)];
        let baru = isi;
        let buang = 0;

        for (const m of paras) {
            const pTeks = m[0].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
            if (!pTeks || pTeks.length < 60) continue;
            if (/diolah dari|ditulis ulang oleh NexShop/i.test(pTeks)) continue;

            for (const ps of PASANGAN) {
                if (!new RegExp(`\\b${ps.paragraf}`, "i").test(pTeks)) continue;

                // Paragraf memuat kata kunci itu. Apakah berita ini memang soal itu?
                const nyambung = ps.judul.some((k) => judulIsi.includes(k.toLowerCase()));
                if (nyambung) continue;

                // TIDAK nyambung -> kontaminasi
                baru = baru.split(m[0]).join("");
                buang++;
                console.log(`  ○  [${b.id}] ${b.title.slice(0, 42)}`);
                console.log(`        buang paragraf soal "${ps.paragraf}": "${pTeks.slice(0, 76)}..."`);
                break;
            }
        }

        if (buang === 0) continue;

        baru = baru.replace(/\n{3,}/g, "\n\n").replace(/<p>\s*<\/p>/g, "").trim();
        const panjangBaru = format.panjangTeks(baru);

        if (panjangBaru < 1200) {
            console.log(`  ⚠️  [${b.id}] dilewati -- jadi ${panjangBaru} kar (terlalu pendek)`);
            continue;
        }

        const { error } = await sb.from("news_articles").update({ content: baru }).eq("id", b.id);
        if (!error) {
            totalBerita++;
            totalDibuang += buang;
            console.log(`     ✅ [${b.id}] ${buang} paragraf dibuang, ${format.panjangTeks(isi)} -> ${panjangBaru}\n`);
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     berita dibersihkan : ${totalBerita}`);
    console.log(`     paragraf dibuang   : ${totalDibuang}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
