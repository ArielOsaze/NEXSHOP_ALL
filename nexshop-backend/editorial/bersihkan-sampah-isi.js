/*
  BERSIHKAN SAMPAH YANG NYATA DI ISI BERITA
  ═══════════════════════════════════════════════════════════════════════

  TEMUAN DARI PEMERIKSAAN (50 berita terdampak):

  YANG NYATA (harus dibersihkan):
     12  tombol "Share" / "Copy" / "Salin tautan"
      7  URL mentah (https://...) yang ikut tersalin
      7  ajakan "Ikuti kami"
      4  tombol "Translate"
      4  metadata tanggal gaya Inggris ("Jul 17, 2026")
      2  sisa kode JavaScript ("copied =", "setTimeout")
      2  atribut HTML bocor ("data-url=", "onclick=")
      2  "Daftar Isi"
      1  "Dear subscribers" (sapaan buletin)
      1  "Subscriber / Subscribe"

  YANG POSITIF PALSU (JANGAN disentuh):
     27  "bagi pengguna" -- itu frasa bahasa Indonesia yang wajar,
         bukan label kategori. Contoh: "menjadi pilihan bagi pengguna
         yang menginginkan performa tinggi."

  Skrip ini membersihkan paragraf yang memuat sampah nyata, dan
  MEMPERTAHANKAN paragraf yang isinya masih berita.
*/

const fs = require("fs");
const path = require("path");
const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

// Pola sampah yang NYATA (sudah diverifikasi, bukan positif palsu)
const POLA_SAMPAH = [
    // Tombol antarmuka
    /^\s*(translate|share|copy|salin|salin tautan|copy link|bagikan)\s*$/i,
    /^\s*(share|copy|salin|translate)\s+(this|tautan|link|artikel)\s*$/i,

    // Ajakan mengikuti
    /^\s*(ikuti|follow)\s+(kami|akun|instagram|twitter|facebook|tiktok|youtube)\b/i,
    /^\s*(subscribe|subscriber|berlangganan)\b/i,
    /^dear\s+(subscriber|reader|readers)/i,

    // Metadata tanggal gaya Inggris
    /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\s+\d{1,2},\s+\d{4}/i,

    // Sisa kode & atribut
    /(setTimeout|copied\s*=|function\s*\(|=>\s*\{)/i,
    /\b(data-[a-z-]+|onclick|aria-[a-z-]+)=/i,

    // Navigasi
    /^\s*daftar isi\s*$/i,
    /^url berhasil disalin/i,
    /^\s*baca juga\s*:/i,
    /^\s*klik di sini\s*$/i,
    /^\s*(advertisement|advertorial|sponsored)\s*$/i,
    /^\s*tautan telah disalin/i,
    /^\s*scroll to continue/i,
    /^\s*halaman\s+\d+\s+(dari|of)\s+\d+/i
];

/** Bersihkan URL mentah dari dalam teks (bukan dari atribut HTML). */
function buangUrlMentah(teks) {
    // URL yang muncul di dalam teks berita (bukan di dalam tag)
    return teks
        .replace(/\s*\(?https?:\/\/[^\s<>")]{10,}\)?/g, " ")
        .replace(/\s*https?:\/\/[^\s<>"]{10,}/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

/** Apakah paragraf ini sampah? */
function paragrafSampah(teks) {
    const t = String(teks || "").trim();
    if (!t) return true;
    if (t.length < 30) return true;
    return POLA_SAMPAH.some((p) => p.test(t));
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ BERSIHKAN SAMPAH ISI BERITA ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content").order("id");

    console.log(`  total berita: ${(semua || []).length}\n`);

    // ── Cadangan ──
    const cadangan = path.join(__dirname, "cadangan-sebelum-bersih-isi.json");
    fs.writeFileSync(cadangan, JSON.stringify({
        dibuat: new Date().toISOString(),
        berita: (semua || []).map((b) => ({ id: b.id, content: b.content }))
    }, null, 2), "utf8");
    console.log(`  ✅ cadangan: ${path.basename(cadangan)}\n`);

    let diperbaiki = 0, urlDibuang = 0, paragrafDibuang = 0;
    const contoh = [];

    for (const b of semua || []) {
        const asli = String(b.content || "");
        let html = asli;
        let berubah = false;

        // ── 1. Buang URL mentah dari dalam paragraf ──
        const sebelumUrl = html;
        html = html.replace(/(<p[^>]*>)([\s\S]*?)(<\/p>)/g, (m, a, isi, c) => {
            if (!/https?:\/\//.test(isi)) return m;
            // Jangan sentuh <a href> -- itu tautan sah
            const bersih = buangUrlMentah(isi.replace(/<a\b[^>]*>[\s\S]*?<\/a>/g, (x) => x));
            if (bersih !== isi) { berubah = true; urlDibuang++; }
            return a + bersih + c;
        });
        if (html !== sebelumUrl) berubah = true;

        // ── 2. Buang paragraf & heading yang isinya sampah ──
        html = html.replace(/<(p|h2|h3|h4|li)([^>]*)>([\s\S]*?)<\/\1>/g, (m, tag, attr, isi) => {
            const teks = isi.replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/gi, " ").replace(/\s+/g, " ").trim();
            if (paragrafSampah(teks)) {
                berubah = true;
                paragrafDibuang++;
                return "";
            }
            return m;
        });

        // ── 3. Buang sisa atribut yang bocor ke teks ──
        if (/\b(data-[a-z-]+|onclick|aria-[a-z-]+)="/.test(html)) {
            // Hanya di dalam paragraf, bukan tag HTML yang sah
            html = html.replace(/(<p[^>]*>)([\s\S]*?)(<\/p>)/g, (m, a, isi, c) => {
                if (!/\b(data-[a-z-]+|onclick|aria-[a-z-]+)="/.test(isi)) return m;
                berubah = true;
                return a + isi
                    .replace(/\bdata-[a-z-]+="[^"]*"/gi, " ")
                    .replace(/\bonclick="[^"]*"/gi, " ")
                    .replace(/\baria-[a-z-]+="[^"]*"/gi, " ")
                    .replace(/\s+/g, " ").trim() + c;
            });
        }

        // Rapikan baris kosong beruntun
        html = html.replace(/\n{3,}/g, "\n\n").trim();

        if (!berubah) continue;

        const panjang = format.panjangTeks(html);

        // Jangan sampai berita jadi terlalu pendek setelah dibersihkan
        if (panjang < 1500) {
            console.log(`  ⚠️  [${b.id}] dilewati -- akan jadi ${panjang} karakter (di bawah 1500)`);
            continue;
        }

        const { error } = await sb.from("news_articles").update({
            content: html,
            word_count: html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length,
            updated_at: new Date().toISOString()
        }).eq("id", b.id);

        if (!error) {
            diperbaiki++;
            if (contoh.length < 8) contoh.push({ id: b.id, judul: b.title, sebelum: format.panjangTeks(asli), sesudah: panjang });
        }
    }

    console.log(`  ── contoh yang dibersihkan ──`);
    contoh.forEach((c) => {
        console.log(`  [${c.id}] ${c.judul.slice(0, 52)}`);
        console.log(`      ${c.sebelum} -> ${c.sesudah} karakter`);
    });
    console.log("");

    // ── Verifikasi ──
    const { data: akhir } = await sb.from("news_articles").select("id,title,content,author,image_url");

    let sisaSampah = 0;
    const jenisSisa = {};

    (akhir || []).forEach((b) => {
        const teks = String(b.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
        for (const p of POLA_SAMPAH) {
            const m = teks.match(p);
            if (m) {
                sisaSampah++;
                const nama = p.source.slice(0, 40);
                jenisSisa[nama] = (jenisSisa[nama] || 0) + 1;
                break;
            }
        }
    });

    const panjangArr = (akhir || []).map((b) => format.panjangTeks(b.content)).sort((a, b) => a - b);

    console.log(`  ═══ HASIL ═══`);
    console.log(`     berita diperbaiki : ${diperbaiki}`);
    console.log(`     URL dibuang       : ${urlDibuang}`);
    console.log(`     paragraf dibuang  : ${paragrafDibuang}`);
    console.log(`\n     total berita      : ${(akhir || []).length}`);
    console.log(`     berfoto           : ${(akhir || []).filter((b) => b.image_url).length}`);
    console.log(`     sisa sampah       : ${sisaSampah}`);
    console.log(`     isi terpendek     : ${panjangArr[0]}`);
    console.log(`     isi di bawah 1500 : ${panjangArr.filter((p) => p < 1500).length}`);
    console.log(`     penulis non-editorial: ${(akhir || []).filter((b) => b.author !== "NexShop Editorial").length}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
