/*
  BERSIHKAN SISA SAMPAH: TOMBOL SOSIAL & READING TIME
  ═══════════════════════════════════════════════════════════════════════

  TEMUAN (dari pemeriksaan satu per satu):

  SAMPAH NYATA (8 berita) -- sisa antarmuka situs sumber:
      "Reading Time: 3 mins read A A A A Reset 0 0 SHARES
       Bagikan ke Facebook Share on Twitter ..."
    Itu deretan tombol & pengaturan ukuran huruf yang ikut tersalin.

  POSITIF PALSU (2 berita) -- JANGAN disentuh:
      "fitur Bagikan Perjalanan atau Share My Ride"   (nama fitur Grab)
      "Pokemon masih share Energi"                    (kata kerja Inggris)

  Skrip ini membuang HANYA pola antarmuka yang jelas, dan mempertahankan
  kata "share" yang merupakan bagian kalimat berita.
*/

const fs = require("fs");
const path = require("path");
const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

/** Pola antarmuka situs yang harus dibuang (bukan kata "share" biasa). */
const POLA_ANTARMUKA = [
    // Deretan pengaturan ukuran huruf + tombol sosial
    /reading\s+time\s*:\s*\d+\s*mins?\s+read[^.]*?(?=\s[A-Z]|$)/gi,
    /\bA\s+A\s+A\s+A\s+Reset\s+\d+\s+\d+\s+SHARES\b[^.]*?(?=\s[A-Z]|$)/gi,
    /\b\d+\s+SHARES?\s+Bagikan\s+ke\s+Facebook\b[^.]*?(?=\s[A-Z]|$)/gi,
    /\bBagikan\s+ke\s+Facebook\s+Share\s+on\s+Twitter\b[^.]*?(?=\s[A-Z]|$)/gi,
    /\bShare\s+on\s+(Twitter|Facebook|WhatsApp|LinkedIn)\b/gi,
    /\bBagikan\s+ke\s+(Facebook|Twitter|WhatsApp|LinkedIn)\b/gi,
    /\bSHARES?\b(?=\s|$)/g,
    // Penghitung & pengaturan
    /\bReset\s+\d+\s+\d+\b/g,
    /\b\d+\s+VIEWS?\b/gi,
    /\bReading\s+Time\b/gi,
    // Tombol "Bagikan" berdiri sendiri
    /(^|[\s.])Bagikan\s+(artikel|berita|ini)\b[^.]*\.?/gi
];

/** Bersihkan satu paragraf dari pola antarmuka. */
function bersihkan(teks) {
    let t = String(teks || "");
    for (const p of POLA_ANTARMUKA) {
        t = t.replace(p, " ");
    }
    t = t.replace(/\s+/g, " ").replace(/\s+([.,;:!?])/g, "$1").trim();
    t = t.replace(/^[,;:.\s]+/, "").trim();
    return t;
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ BERSIHKAN SISA SAMPAH ANTARMUKA ═══\n`);

    // Hanya berita yang terbukti memuat pola antarmuka
    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content").order("id");

    const terdampak = (semua || []).filter((b) => {
        const t = String(b.content || "").replace(/<[^>]+>/g, " ");
        return /reading\s+time|shares?\s+bagikan|bagikan\s+ke\s+facebook|share\s+on\s+(twitter|facebook)/i.test(t);
    });

    console.log(`  berita terdampak: ${terdampak.length}\n`);

    if (terdampak.length === 0) { console.log("  ✅ tidak ada\n"); return; }

    // Cadangan
    const cadangan = path.join(__dirname, "cadangan-sebelum-bersih3.json");
    fs.writeFileSync(cadangan, JSON.stringify({
        dibuat: new Date().toISOString(),
        berita: terdampak.map((b) => ({ id: b.id, content: b.content }))
    }, null, 2), "utf8");

    let diperbaiki = 0;

    for (const b of terdampak) {
        const asli = String(b.content || "");

        // Bersihkan isi tiap paragraf & heading
        let html = asli.replace(/<(p|h2|h3|h4|li)([^>]*)>([\s\S]*?)<\/\1>/g, (m, tag, attr, isi) => {
            const bersih = bersihkan(isi.replace(/<[^>]+>/g, " "));
            if (bersih.length < 25) return "";
            return `<${tag}${attr}>${bersih}</${tag}>`;
        });

        // Bersihkan juga teks telanjang di luar tag
        html = html.replace(/(^|>)([^<]{40,})(<|$)/g, (m, a, teks, c) => a + bersihkan(teks) + c);

        html = html.replace(/\n{3,}/g, "\n\n").trim();

        if (html === asli) continue;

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
            console.log(`  ✅ [${b.id}] ${b.title.slice(0, 48)}`);
            console.log(`      ${format.panjangTeks(asli)} -> ${panjang} karakter\n`);
        }
    }

    // ── Verifikasi ──
    const { data: akhir } = await sb.from("news_articles").select("id,title,content,author,image_url");

    const POLA_CEK = [
        { nama: "Reading Time", pola: /reading\s+time/i },
        { nama: "SHARES Bagikan", pola: /shares?\s+bagikan|bagikan\s+ke\s+facebook/i },
        { nama: "Share on Twitter", pola: /share\s+on\s+(twitter|facebook)/i },
        { nama: "Translate", pola: /\btranslate\b/i },
        { nama: "Dear subscribers", pola: /dear\s+(subscriber|reader)/i },
        { nama: "URL mentah", pola: /https?:\/\/[^\s<"]{15,}/ },
        { nama: "sisa kode JS", pola: /(setTimeout|copied\s*=|=>\s*\{)/ },
        { nama: "metadata tanggal EN", pola: /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\s+\d{1,2},\s+\d{4}\b/i },
        { nama: "A A A A Reset", pola: /A\s+A\s+A\s+A\s+Reset/i }
    ];

    const hitung = {};
    let total = 0;

    (akhir || []).forEach((b) => {
        const teks = String(b.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
        for (const p of POLA_CEK) {
            if (p.pola.test(teks)) { hitung[p.nama] = (hitung[p.nama] || 0) + 1; total++; }
        }
    });

    const panjangArr = (akhir || []).map((b) => format.panjangTeks(b.content)).sort((a, b) => a - b);

    console.log(`  ═══ HASIL ═══`);
    console.log(`     diperbaiki: ${diperbaiki}`);
    console.log(`\n     total berita      : ${(akhir || []).length}`);
    console.log(`     berfoto           : ${(akhir || []).filter((b) => b.image_url).length}`);
    console.log(`     isi terpendek     : ${panjangArr[0]}`);
    console.log(`     isi di bawah 1500 : ${panjangArr.filter((p) => p < 1500).length}`);
    console.log(`     penulis non-editorial: ${(akhir || []).filter((b) => b.author !== "NexShop Editorial").length}`);

    if (total === 0) console.log(`\n     ✅ BERSIH — tidak ada sampah tersisa`);
    else {
        console.log(`\n     ❌ sisa: ${total}`);
        Object.entries(hitung).forEach(([n, c]) => console.log(`        ${c}  ${n}`));
    }
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
