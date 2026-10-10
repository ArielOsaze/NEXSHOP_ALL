/*
  BERSIHKAN ICON GAJELAS & COPYWRITING ANOMALI
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "gausa ada icon icon gajelas perhatiin copywriting jgn smpe ada anomali"

  TEMUAN NYATA (dari pemeriksaan isi berita):

  (A) ICON PANAH SEBAGAI COPYWRITING -- berita [115]
      Isinya memuat:
        "...untuk top up game, produk digital, dan layanan reseller.
         Lihat NexShop → Situs langsung ↗ saybot.nexshop.cloud
         Komunikasi SayBot Ruang kerja..."
      Tanda "→" dan "↗" itu TOMBOL TAUTAN dari situs sumber, bukan
      kalimat berita. Total 10 icon di berita itu.

  (B) SIMBOL MEREK DALAM NAMA PRODUK
      [446] "Monster Hunter Wilds™", "Street Fighter™ 6"      (6 simbol)
      [494] "Snapdragon® 8 Elite Gen 5"                        (2 simbol)
      [826] "Intel® Core™ i7-14650HX", "NVIDIA® GeForce RTX™"  (12 simbol)

      Simbol ™ dan ® adalah penanda merek dagang. Dalam penulisan berita
      Indonesia yang bersih, simbol itu TIDAK dipakai -- cukup namanya saja
      ("Monster Hunter Wilds", "Snapdragon 8 Elite Gen 5").

  CARA KERJA:
    1. Buang kalimat/baris yang memuat pola tautan ber-icon (→ ↗)
    2. Buang simbol ™ dan ® dari seluruh teks
    3. Bersihkan spasi ganda yang tersisa
    4. Jangan simpan kalau berita jadi < 1500 karakter
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ BERSIHKAN ICON & COPYWRITING ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content").order("id");

    let diperbaiki = 0, dilewati = 0;
    let totalPanah = 0, totalMerek = 0;

    for (const b of semua || []) {
        let isi = String(b.content || "");
        const asli = isi;
        let panah = 0, merek = 0;

        // ── (A) Buang baris/kalimat yang memuat tautan ber-icon ──
        // Pola: "Lihat X → Situs langsung ↗ domain" atau serupa
        const POLA_PANAH = [
            /[^.!?<]{0,80}→[^.!?<]{0,120}↗[^.!?<]{0,80}/g,      // → ... ↗
            /[^.!?<]{0,60}→[^.!?<]{0,80}/g,                      // → tunggal
            /[^.!?<]{0,60}↗[^.!?<]{0,80}/g                       // ↗ tunggal
        ];

        for (const p of POLA_PANAH) {
            const cocok = isi.match(p);
            if (!cocok) continue;
            for (const c of cocok) {
                // Hanya buang kalau memang berbentuk tautan/navigasi
                if (/Lihat\s|Situs langsung|Kunjungi|Buka\s|klik\s|Klik\s|Selengkapnya|domain|\.cloud|\.id|\.com|http/i.test(c)) {
                    isi = isi.split(c).join(" ");
                    panah++;
                }
            }
        }

        // Sisa icon panah yang masih ada (tanpa konteks tautan) -> dibuang
        const sisaPanah = (isi.match(/[→↗]/g) || []).length;
        if (sisaPanah > 0) {
            isi = isi.replace(/[→↗]/g, " ");
            panah += sisaPanah;
        }

        // ── (B) Buang simbol merek ──
        const sebelumMerek = isi;
        isi = isi.replace(/[™®©]/g, "");
        merek = (sebelumMerek.match(/[™®©]/g) || []).length;

        if (panah === 0 && merek === 0) continue;

        // Rapikan spasi
        isi = isi
            .replace(/\s{2,}/g, " ")
            .replace(/\s+([.,;:!?])/g, "$1")
            .replace(/([>])\s+/g, "$1")
            .replace(/\s+([<])/g, "$1")
            .replace(/<p>\s*<\/p>/g, "")
            .replace(/\n{3,}/g, "\n\n")
            .trim();

        const panjangBaru = format.panjangTeks(isi);

        if (panjangBaru < 1500) {
            dilewati++;
            console.log(`  ⚠️  [${b.id}] dilewati -- jadi ${panjangBaru} kar`);
            continue;
        }

        const { error } = await sb.from("news_articles").update({ content: isi }).eq("id", b.id);

        if (error) console.log(`  ❌ [${b.id}] ${error.message}`);
        else {
            diperbaiki++;
            totalPanah += panah;
            totalMerek += merek;
            console.log(`  ✅ [${b.id}] panah ${panah}, merek ${merek}, ${format.panjangTeks(asli)} -> ${panjangBaru}  (${b.title.slice(0, 36)})`);
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     berita diperbaiki : ${diperbaiki}`);
    console.log(`     icon panah dibuang: ${totalPanah}`);
    console.log(`     simbol merek      : ${totalMerek}`);
    console.log(`     dilewati          : ${dilewati}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
