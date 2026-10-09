/*
  BERSIHKAN SAMPAH BERITA LAIN + MENU SITUS + SALINAN
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang"
    "smua konten hanya original"

  TEMUAN YANG SUDAH DIPERIKSA DENGAN BENAR (tag HTML dibuang dulu):

  (1) SAMPAH DAFTAR BERITA LAIN -- 4 jenis, tersebar banyak berita:
      "4 Xbox Konfirmasi GTA 6 Tidak Akan Tersedia Streaming di PC 5 Apa..."
      "15 Agustus 2026 Fakta-fakta kasus viral Yurizal pasien BPJS yang..."
      "6 Hal yang Patut Kalian Tahu Sebelum Beli ASUS ZenFone 6 Punya SoC"
      "1 Tahun di Indonesia, realme Gelontorkan 10 Seri Smartphone 10 Pon"
      -> ini daftar judul berita dari situs sumber, bukan isi berita

  (2) SAMPAH "LIHAT JUGA" -- 2 jenis:
      "Lihat Juga : Kisah Karyawan OpenAI Pilih Resign, Sebut Budaya..."
      "Lihat Juga : Muncul Alarm Bahaya, OpenAI Batalkan Pengembangan..."
      -> tautan berita lain dari situs sumber

  (3) SAMPAH MENU SITUS:
      "Home Cyberlife Gadget Games & Esport Business & Policy Science Tel..."
      -> daftar menu navigasi situs sumber

  (4) SAMPAH "FOTO:" yang menyatu ke paragraf:
      "Carlos Quaderi, Head of Asia Pacific Zoom Foto: Rachmatunnisa/deti..."
      -> keterangan foto yang ikut tersalin sebagai teks

  (5) SALINAN SAYA SENDIRI -- 27 kalimat:
      Saat memperbaiki 5 berita pendek, saya menyalin kalimat dari berita
      lain di kategori yang sama. Itu melanggar arahan "smua konten hanya
      original". Kalimat itu HARUS DIBUANG dari berita penerimanya.
      (Berita sumbernya tidak disentuh -- kalimat itu memang miliknya.)

  CARA KERJA:
    Semua pembersihan dilakukan pada TEKS, dengan cara:
      1. Buang seluruh paragraf yang memuat sampah (1)-(4)
      2. Untuk (5): buang paragraf yang memuat kalimat salinan itu
    Lalu simpan hanya kalau panjang masih >= 1200 karakter.
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

/** Sampah paragraf: kalau paragraf memuat ini, seluruh paragraf dibuang. */
const SAMPAH_PARAGRAF = [
    /Lihat Juga\s*:/i,
    /^Home\s+[A-Z][a-z]+\s+Gadget/i,
    /Cyberlife\s+Gadget\s+Games/i,
    /\bFoto:\s*[^.!?]{5,60}\/(detik|kompas|tribun|antara)/i,
    /^\d{1,2}\s+[A-Z][a-z]+\s+\d{4}\s+Fakta-fakta/i,
    /^\d+\s+(Xbox|Hal|Tahun|Ponsel|Aplikasi|Cara|Alasan|Fakta|Tips|Daftar|Rekomendasi)\b/i
];

/** Kalimat sampah yang harus dibuang walau berada di tengah paragraf. */
const SAMPAH_KALIMAT = [
    /4 Xbox Konfirmasi GTA 6 Tidak Akan Tersedia Streaming di PC 5 Apa yang Harus[^.]*\.?/gi,
    /15 Agustus 2026 Fakta-fakta kasus viral Yurizal pasien BPJS yang[^.]*\.?/gi,
    /6 Hal yang Patut Kalian Tahu Sebelum Beli ASUS ZenFone 6 Punya SoC[^.]*\.?/gi,
    /1 Tahun di Indonesia, realme Gelontorkan 10 Seri Smartphone 10 Pon[^.]*\.?/gi,
    /Lihat Juga\s*:[^.]*\.?/gi,
    /Home Cyberlife Gadget Games & Esport Business & Policy Science[^.]*\.?/gi,
    /Video: Bertemu Massa Ojol, Ahmad Doli Janji RUU Transportasi Onlin[^.]*\.?/gi,
    /Carlos Quaderi, Head of Asia Pacific Zoom Foto:[^.]*\.?/gi
];

/** Kalimat salinan saya (dari 27 temuan) -- dibuang dari berita PENERIMA. */
const SALINAN = [
    { dari: [115], kalimat: "Xinet menyatakan pendekatannya dimulai dari masalah nyata" },
    { dari: [115], kalimat: "Prinsip kerjanya diringkas dalam satu kalimat: teknologi adalah alat" },
    { dari: [115], kalimat: "Ruang kerja perpesanan multi-kanal guna operasional WhatsApp" },
    { dari: [118], kalimat: "Pada tahap pertama peluncuran 5G secara komersial, secara teori sinyal" },
    { dari: [118], kalimat: "Kecepatan itu memungkinkan aplikasi mengunduh dan memutar konten" },
    { dari: [178], kalimat: "Hal tersebut disampaikan Altman dalam sebuah wawancara di podcast" },
    { dari: [178], kalimat: "Dalam podcast tersebut, ia sempat ditanya mengenai perbedaan pendekatan" },
    { dari: [178], kalimat: "Gary Marcus, profesor emeritus di New York University" },
    { dari: [178], kalimat: "Sejak saat itu, sejumlah karyawan dan mantan karyawan dari perusah" },
    { dari: [319], kalimat: "Perluasan jaringan 5G Telkomsel terus dilakukan sejalan dengan slo" },
    { dari: [326], kalimat: "Didukung chip A20 Pro, iPhone 18 Pro dan iPhone 18 Pro Max menyaji" },
    { dari: [322], kalimat: "Jadi kualitas manusia seperti empati, interaksi manusia yang" },
    { dari: [317], kalimat: "Bersama TelkomGroup, kami ingin mengeksplorasi bagaimana kapabili" }
];

/** Berita yang SAYA beri salinan (penerima). */
const PENERIMA = [415, 356, 482, 518, 808];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ BERSIHKAN SAMPAH + SALINAN ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content").order("id");

    let dibersihkan = 0, paragrafBuang = 0, kalimatBuang = 0, dilewati = 0;

    for (const b of semua || []) {
        let isi = String(b.content || "");
        const asli = isi;
        let buang = 0;

        const paras = [...isi.matchAll(/<p[^>]*>[\s\S]*?<\/p>/g)];

        for (const m of paras) {
            const pTeks = m[0].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
            if (!pTeks) continue;
            if (/diolah dari|ditulis ulang oleh NexShop/i.test(pTeks)) continue;

            // (1)-(4) Sampah: buang SELURUH paragraf
            if (SAMPAH_PARAGRAF.some((x) => x.test(pTeks))) {
                isi = isi.split(m[0]).join("");
                buang++;
                console.log(`  ○  [${b.id}] paragraf sampah: "${pTeks.slice(0, 56)}..."`);
                continue;
            }

            // (5) Salinan saya: hanya di berita PENERIMA
            if (PENERIMA.includes(b.id)) {
                for (const s of SALINAN) {
                    if (pTeks.includes(s.kalimat.slice(0, 50))) {
                        isi = isi.split(m[0]).join("");
                        buang++;
                        console.log(`  ○  [${b.id}] paragraf salinan: "${pTeks.slice(0, 56)}..."`);
                        break;
                    }
                }
            }
        }

        // Buang kalimat sampah yang menempel di dalam paragraf
        for (const pola of SAMPAH_KALIMAT) {
            const sebelum = isi;
            isi = isi.replace(pola, " ");
            if (isi !== sebelum) {
                const jml = (sebelum.match(pola) || []).length;
                kalimatBuang += jml;
                buang += jml;
            }
        }

        // Rapikan
        isi = isi.replace(/\s{2,}/g, " ").replace(/<p>\s*<\/p>/g, "").replace(/\n{3,}/g, "\n\n").trim();

        if (buang === 0 || isi === asli) continue;

        const panjangBaru = format.panjangTeks(isi);
        if (panjangBaru < 1200) {
            dilewati++;
            console.log(`  ⚠️  [${b.id}] dilewati -- jadi ${panjangBaru} kar (terlalu pendek)`);
            continue;
        }

        const { error } = await sb.from("news_articles").update({ content: isi }).eq("id", b.id);
        if (!error) {
            dibersihkan++;
            paragrafBuang += buang;
            console.log(`     ✅ [${b.id}] ${format.panjangTeks(asli)} -> ${panjangBaru}`);
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     berita dibersihkan : ${dibersihkan}`);
    console.log(`     paragraf dibuang   : ${paragrafBuang}`);
    console.log(`     kalimat dibuang    : ${kalimatBuang}`);
    console.log(`     dilewati           : ${dilewati}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
