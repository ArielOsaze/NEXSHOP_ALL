/*
  BERSIHKAN BAHAN PANJANG
  ═══════════════════════════════════════════════════════════════════════

  Bahan yang terkumpul masih memuat sampah dari halaman sumber:
    - sisa kode JavaScript: `{ copied = true; setTimeout(() => ...) }`
    - atribut bocor: `data-url="..." data-title="..."`
    - teks navigasi situs: "URL berhasil disalin", "Daftar Isi", "Baca juga"
    - ajakan berlangganan, iklan, dan tautan media sosial

  Kalau tidak dibersihkan, sampah ini ikut terbaca saat menulis dan bisa
  lolos ke berita terbit. Skrip ini membersihkan SELURUH berkas bahan.

  ARAHAN PEMILIK TOKO:
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang"
*/

const fs = require("fs");
const path = require("path");

const DIR = path.join(__dirname, "bahan-panjang");

// ── Pola yang menandakan paragraf itu SAMPAH, bukan isi berita ──
const POLA_SAMPAH = [
    /copied\s*=\s*(true|false)/i,
    /setTimeout\s*\(/i,
    /data-url\s*=/i,
    /data-title\s*=/i,
    /data-image\s*=/i,
    /_pt\s*\(/i,
    /URL berhasil disalin/i,
    /^(Daftar Isi|Baca juga|Baca Juga|Simak|Ikuti|Bagikan)/i,
    /^(SCROLL TO CONTINUE|ADVERTISEMENT|ADVERTORIAL)/i,
    /^(Share|Tweet|WhatsApp|Facebook|Twitter|Instagram|TikTok)\s*$/i,
    /^\(?Baca halaman selanjutnya/i,
    /klik di sini/i,
    /unduh aplikasi/i,
    /berlangganan/i,
    /^\s*\[\s*\]\s*$/,
    /^window\.|^document\.|^function\s|^var\s|^const\s|^let\s/,
    /^\s*\}\s*\)?\s*;?\s*$/,
    /^Sumber:\s*(https?:|www\.)/i,
    /^(Tags?|Kategori|Label)\s*:/i,
    /^(Penulis|Editor|Reporter)\s*:\s*$/i,
    /^Fotografer\s*:\s*$/i,
    /^TOPIK\s*$/i,
    /^Halaman\s+\d+/i,
    /^(Next|Prev|Previous|Selanjutnya|Sebelumnya)\s*$/i,
    /^(Home|Beranda|News|Tekno|Sport|Entertainment)\s*[›>\/]/i
];

// Sisa atribut HTML yang bocor ke dalam teks
const POLA_ATRIBUT = [
    /\bdata-[a-z-]+="[^"]*"/gi,
    /\bclass="[^"]*"/gi,
    /\bid="[^"]*"/gi,
    /\bonclick="[^"]*"/gi,
    /\bhref="[^"]*"/gi,
    /\baria-[a-z-]+="[^"]*"/gi,
    /\bstyle="[^"]*"/gi,
    /\btarget="[^"]*"/gi,
    /\brel="[^"]*"/gi
];

/** Bersihkan satu paragraf. Kembalikan null kalau seluruhnya sampah. */
function bersihkanParagraf(p) {
    if (!p || typeof p !== "string") return null;

    let t = p;

    // Buang sisa atribut HTML
    POLA_ATRIBUT.forEach((pola) => { t = t.replace(pola, " "); });

    // Buang sisa kode di dalam tanda kurung kurawal
    t = t.replace(/\{[^{}]*\}/g, " ");
    t = t.replace(/\}\s*\)\s*;?/g, " ");

    // Buang sisa tag
    t = t.replace(/<[^>]*>/g, " ");

    // Buang entitas HTML
    t = t.replace(/&[a-z]+;/gi, " ").replace(/&#\d+;/g, " ");

    // Rapikan spasi
    t = t.replace(/\s+/g, " ").trim();

    if (!t) return null;

    // Buang kalau isinya cuma sampah
    if (POLA_SAMPAH.some((pola) => pola.test(t))) return null;

    // Buang paragraf yang terlalu pendek (biasanya potongan navigasi)
    if (t.length < 40) return null;

    // Buang yang tidak punya huruf sama sekali
    if (!/[a-zA-Z]{3}/.test(t)) return null;

    // Buang yang didominasi simbol (bukan kalimat)
    const huruf = (t.match(/[a-zA-Z]/g) || []).length;
    if (huruf / t.length < 0.55) return null;

    return t;
}

(async () => {
    if (!fs.existsSync(DIR)) {
        console.log(`  ❌ folder tidak ada: ${DIR}`);
        return;
    }

    const berkas = fs.readdirSync(DIR).filter((f) => f.startsWith("bahan-") && f.endsWith(".json"));
    console.log(`\n  ═══ BERSIHKAN ${berkas.length} BERKAS BAHAN ═══\n`);

    let totalSebelum = 0, totalSesudah = 0, totalBuang = 0, beritaDibuang = 0;

    for (const f of berkas) {
        const jalur = path.join(DIR, f);
        const data = JSON.parse(fs.readFileSync(jalur, "utf8"));
        const keluar = [];

        for (const b of data) {
            const sebelum = (b.paragraf || []).length;
            const bersih = (b.paragraf || [])
                .map(bersihkanParagraf)
                .filter((p) => p !== null);

            totalSebelum += sebelum;
            totalSesudah += bersih.length;
            totalBuang += sebelum - bersih.length;

            const panjang = bersih.join(" ").length;

            // Setelah dibersihkan, berita harus tetap punya isi yang layak
            if (bersih.length >= 5 && panjang >= 700) {
                keluar.push({
                    ...b,
                    paragraf: bersih,
                    panjang,
                    dibuang: sebelum - bersih.length
                });
            } else {
                beritaDibuang++;
            }
        }

        fs.writeFileSync(jalur, JSON.stringify(keluar, null, 2), "utf8");
        console.log(`  ✅ ${f.padEnd(16)} ${String(data.length).padStart(3)} berita -> ${String(keluar.length).padStart(3)} layak  (buang ${totalBuang} paragraf sampah sejauh ini)`);
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     paragraf sebelum : ${totalSebelum}`);
    console.log(`     paragraf sesudah : ${totalSesudah}`);
    console.log(`     paragraf sampah  : ${totalBuang}  (${Math.round(totalBuang / Math.max(1, totalSebelum) * 100)}%)`);
    console.log(`     berita dibuang   : ${beritaDibuang}  (isi terlalu tipis setelah dibersihkan)`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
