/*
  BERSIHKAN SAMPAH YANG MENEMPEL DI DALAM PARAGRAF
  ═══════════════════════════════════════════════════════════════════════

  MASALAH YANG MASIH ADA:
  Pembersih sebelumnya hanya membuang paragraf yang SELURUHNYA sampah.
  Tapi ada sampah yang MENEMPEL di awal paragraf berita, contoh nyata:

    "Translate AWS Summit Jakarta 2026 akan Soroti Tantangan Efisiensi
     Cloud dan Adopsi AI Acara akan digelar Kamis, 6 Agustus 2026
     mendatang di The Ritz-Carlton Jakarta Jul 17, 2026 1 Share Dear
     subscribers, Tekanan efisiensi merombak cara startup..."

  Di situ sampah menempel jadi satu dengan isi berita:
    - "Translate"           (tombol penerjemah)
    - "Jul 17, 2026"        (metadata tanggal)
    - "1 Share"             (tombol bagikan)
    - "Dear subscribers,"   (sapaan buletin)
    - judul berita diulang  (judul + isi tercampur)

  Skrip ini membersihkan di TINGKAT KALIMAT:
    1. Buang potongan sampah di mana pun dalam paragraf
    2. Buang pengulangan judul di dalam isi
    3. Buang sisa metadata & tombol
*/

const fs = require("fs");
const path = require("path");
const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

/** Buang sampah yang menempel di dalam satu paragraf. */
function bersihkanParagraf(teks, judul) {
    let t = String(teks || "");

    // ── 1. Tombol & label di awal ──
    t = t.replace(/^\s*translate\s+/i, "");
    t = t.replace(/^\s*(share|copy|salin|bagikan)\s+/i, "");

    // ── 2. Metadata tanggal gaya Inggris di mana pun ──
    t = t.replace(/\s*\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\s+\d{1,2},\s+\d{4}\b\s*/gi, " ");
    // Tanggal gaya Indonesia yang menggantung tanpa konteks
    t = t.replace(/\s*\b\d{1,2}\s+(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\s+\d{4}\b\s*(?=[A-Z])/gi, " ");

    // ── 3. Angka + Share/Copy (tombol dengan penghitung) ──
    t = t.replace(/\s*\b\d+\s+(share|copy|salin|komentar|comment|views?|dilihat)\b\s*/gi, " ");

    // ── 4. Sapaan buletin ──
    t = t.replace(/\s*\bdear\s+(subscriber|reader|readers)\s*,?\s*/gi, " ");
    t = t.replace(/\s*\b(hello|hi)\s+(subscriber|reader|readers)\s*,?\s*/gi, " ");

    // ── 5. Ajakan mengikuti & berlangganan ──
    t = t.replace(/\s*\b(ikuti|follow)\s+(kami|akun|instagram|twitter|facebook|tiktok|youtube)[^.]*\.?/gi, " ");
    t = t.replace(/\s*\b(subscribe|berlangganan)\s+(sekarang|kami|untuk)[^.]*\.?/gi, " ");

    // ── 6. Judul yang diulang di dalam isi ──
    if (judul && String(judul).length > 20) {
        const judulEsc = String(judul).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        t = t.replace(new RegExp(`\\s*${judulEsc}\\s*`, "gi"), " ");
    }

    // ── 7. URL mentah ──
    t = t.replace(/\s*\(?https?:\/\/[^\s<>")]{10,}\)?/g, " ");

    // ── 8. Sisa kode & atribut ──
    t = t.replace(/\b(data-[a-z-]+|onclick|aria-[a-z-]+)="[^"]*"/gi, " ");
    t = t.replace(/(setTimeout|copied\s*=|=>\s*\{)[^}]*\}?/gi, " ");

    // ── 9. Rapikan ──
    t = t.replace(/\s+/g, " ").replace(/\s+([.,;:!?])/g, "$1").trim();
    // Buang koma/kata sambung menggantung di awal
    t = t.replace(/^[,;:.\s]+/, "").trim();

    return t;
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ BERSIHKAN SAMPAH DALAM PARAGRAF ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content").order("id");

    console.log(`  total berita: ${(semua || []).length}\n`);

    // Cadangan
    const cadangan = path.join(__dirname, "cadangan-sebelum-bersih2.json");
    fs.writeFileSync(cadangan, JSON.stringify({
        dibuat: new Date().toISOString(),
        berita: (semua || []).map((b) => ({ id: b.id, content: b.content }))
    }, null, 2), "utf8");

    let diperbaiki = 0, paragrafDiubah = 0;

    for (const b of semua || []) {
        const asli = String(b.content || "");
        let berubah = false;

        // Bersihkan isi SETIAP paragraf & heading
        let html = asli.replace(/<(p|h2|h3|h4|li|figcaption)([^>]*)>([\s\S]*?)<\/\1>/g, (m, tag, attr, isi) => {
            // Jangan sentuh figcaption yang memuat kredit foto
            if (tag === "figcaption") return m;

            const bersih = bersihkanParagraf(isi.replace(/<[^>]+>/g, " "), b.title);
            if (bersih !== isi.replace(/\s+/g, " ").trim()) {
                paragrafDiubah++;
                berubah = true;
            }

            // Paragraf jadi kosong -> buang
            if (bersih.length < 25) { berubah = true; return ""; }

            return `<${tag}${attr}>${bersih}</${tag}>`;
        });

        // Bersihkan juga teks yang TIDAK di dalam tag (mis. teks telanjang)
        html = html.replace(/(^|>)([^<]{40,})(<|$)/g, (m, a, teks, c) => {
            const bersih = bersihkanParagraf(teks, b.title);
            if (bersih !== teks.trim()) { berubah = true; paragrafDiubah++; }
            return a + bersih + c;
        });

        html = html.replace(/\n{3,}/g, "\n\n").trim();
        if (!berubah) continue;

        const panjang = format.panjangTeks(html);
        if (panjang < 1500) {
            console.log(`  ⚠️  [${b.id}] dilewati -- akan jadi ${panjang} karakter`);
            continue;
        }

        const { error } = await sb.from("news_articles").update({
            content: html,
            word_count: html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length,
            updated_at: new Date().toISOString()
        }).eq("id", b.id);

        if (!error) {
            diperbaiki++;
            if (diperbaiki <= 10) {
                console.log(`  ✅ [${b.id}] ${b.title.slice(0, 48)}`);
                console.log(`      ${format.panjangTeks(asli)} -> ${panjang} karakter`);
            }
        }
    }

    console.log(`\n  ── VERIFIKASI ──\n`);

    const { data: akhir } = await sb.from("news_articles").select("id,title,content,author,image_url");

    // Periksa sisa sampah di seluruh berita
    const POLA_CEK = [
        { nama: "Translate", pola: /\btranslate\b/i },
        { nama: "Share/Copy", pola: /\b\d*\s*(share|copy link|salin tautan)\b/i },
        { nama: "Dear subscribers", pola: /dear\s+(subscriber|reader)/i },
        { nama: "URL mentah", pola: /https?:\/\/[^\s<"]{15,}/ },
        { nama: "sisa kode JS", pola: /(setTimeout|copied\s*=|=>\s*\{)/ },
        { nama: "atribut bocor", pola: /\b(data-[a-z-]+|onclick|aria-[a-z-]+)="/ },
        { nama: "metadata tanggal EN", pola: /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\s+\d{1,2},\s+\d{4}\b/i }
    ];

    const hitung = {};
    let totalKena = 0;

    (akhir || []).forEach((b) => {
        const teks = String(b.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
        for (const p of POLA_CEK) {
            if (p.pola.test(teks)) {
                hitung[p.nama] = (hitung[p.nama] || 0) + 1;
                totalKena++;
            }
        }
    });

    const panjangArr = (akhir || []).map((b) => format.panjangTeks(b.content)).sort((a, b) => a - b);

    console.log(`  ═══ HASIL ═══`);
    console.log(`     berita diperbaiki : ${diperbaiki}`);
    console.log(`     paragraf diubah   : ${paragrafDiubah}`);
    console.log(`\n     total berita      : ${(akhir || []).length}`);
    console.log(`     berfoto           : ${(akhir || []).filter((b) => b.image_url).length}`);
    console.log(`     isi terpendek     : ${panjangArr[0]}`);
    console.log(`     isi di bawah 1500 : ${panjangArr.filter((p) => p < 1500).length}`);
    console.log(`     penulis non-editorial: ${(akhir || []).filter((b) => b.author !== "NexShop Editorial").length}`);

    if (totalKena === 0) {
        console.log(`\n     ✅ TIDAK ADA SAMPAH TERSISA`);
    } else {
        console.log(`\n     ❌ sisa sampah: ${totalKena}`);
        Object.entries(hitung).forEach(([n, c]) => console.log(`        ${c}  ${n}`));
    }
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
