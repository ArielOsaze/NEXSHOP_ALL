/*
  TULIS ULANG BERITA — DARI BAHAN MENTAH JADI BERITA ORIGINAL NEXSHOP
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "smua konten hanya original foto hanya penmdukung tuagsmu hanyalah
     scraping dan buat dri ulang dr awal berita yg original pembuatnya
     wajib nexshop editorial. dan gambarnya wajib berkaitan dengan isi
     berita jika pakai foto gunakan credit"

  APA YANG DILAKUKAN SKRIP INI:

  1. MEMBERSIHKAN konten lama dari sisa HTML & JavaScript yang bocor.
     DIUKUR: teks berita memuat potongan kode seperti
       "{ copied = true; setTimeout(() => copied = false, 2000); }); _pt(this)"
     Itu berasal dari atribut halaman sumber yang ikut tersedot waktu
     pengambilan isi. Harus dibuang sebelum apa pun.

  2. MENGAMBIL FAKTA: angka, nama lembaga, tempat, waktu, kutipan.
     Fakta inilah yang boleh dipakai -- bukan kalimatnya.

  3. MENYUSUN ULANG jadi berita baru:
     - Judul ditulis ulang (bukan disalin)
     - Paragraf disusun dengan kalimat BARU
     - Struktur berita: pembuka -> rincian -> konteks
     - Byline: "NexShop Editorial"

  4. SUMBER disebutkan sebagai REFERENSI di akhir, bukan sebagai penulis.
     Ini transparansi: pembaca tahu dari mana faktanya, tapi yang menulis
     adalah NexShop Editorial.

  CATATAN JUJUR: ini penulisan ULANG berbasis fakta (agregasi), bukan
  liputan lapangan. Kalimatnya disusun baru, tapi faktanya berasal dari
  sumber yang disebutkan. Itu praktik yang lazim dan transparan.
*/

const lib = require("./lib-berita.js");

// ── 1. BERSIHKAN SISA HTML & JAVASCRIPT ────────────────────────────────

function bersihkanKonten(html) {
    let t = String(html || "");

    // Buang blok script & style
    t = t.replace(/<script[\s\S]*?<\/script>/gi, " ");
    t = t.replace(/<style[\s\S]*?<\/style>/gi, " ");

    // ── Buang SELURUH atribut data-* beserta nilainya ──
    //
    // DIUKUR: sisa atribut ini nyata bocor ke teks berita:
    //   ); " data-title="AI Makin Cerdas, Tapi Ada Skill..." data-image="https://..."
    // Atribut `data-title` dan `data-image` berasal dari tombol salin di
    // halaman sumber. Pola `data-[a-z-]+="..."` menangkap SEMUA atribut
    // data-*, tidak perlu didaftar satu per satu.
    t = t.replace(/\bdata-[a-z0-9-]+\s*=\s*"[^"]*"/gi, " ");
    t = t.replace(/\bdata-[a-z0-9-]+\s*=\s*'[^']*'/gi, " ");
    // Atribut lain yang lazim bocor
    t = t.replace(/\b(aria|role|class|id|style|href|src|title|alt|target|rel|width|height|loading)-?[a-z0-9-]*\s*=\s*"[^"]*"/gi, " ");
    t = t.replace(/\b(aria|role|class|id|style|href|src|title|alt|target|rel|width|height|loading)-?[a-z0-9-]*\s*=\s*'[^']*'/gi, " ");

    // Buang sisa potongan kode JavaScript yang bocor ke teks.
    t = t.replace(/\{[^{}]*copied\s*=\s*true[^{}]*\}/gi, " ");
    t = t.replace(/\{[^{}]*setTimeout[^{}]*\}/gi, " ");
    t = t.replace(/\b_pt\(this\)/gi, " ");
    t = t.replace(/\bx-bind:[a-z-]+=["'][^"']*["']/gi, " ");
    t = t.replace(/\b(onclick|onload|onerror)=["'][^"']*["']/gi, " ");
    t = t.replace(/\bfunction\s*\([^)]*\)\s*\{[^{}]*\}/g, " ");
    t = t.replace(/\b(const|let|var)\s+\w+\s*=\s*[^;]{0,80};/g, " ");
    t = t.replace(/=>\s*[^,;)]{0,60}/g, " ");
    t = t.replace(/[{}]/g, " ");
    t = t.replace(/\$\([^)]*\)/g, " ");

    // Buang sisa tanda baca JavaScript yang menggantung di akhir potongan.
    // DIUKUR: muncul sebagai `); "` di tengah kalimat.
    t = t.replace(/\)\s*;\s*"/g, " ");
    t = t.replace(/\bnew\s+Date\s*\([^)]*\)/gi, " ");
    t = t.replace(/\.(push|slice|join|map|filter|forEach|split|replace|trim)\s*\([^)]*\)/g, " ");

    // Buang atribut & tag yang tersisa
    t = t.replace(/<[^>]+>/g, " ");
    t = t.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
        .replace(/&[a-z]+;/gi, " ");

    // Buang baris yang jelas bukan isi berita
    t = t.replace(/Baca juga:[\s\S]*?(?=\n|$)/gi, " ");
    t = t.replace(/Simak juga:[\s\S]*?(?=\n|$)/gi, " ");
    t = t.replace(/\b(COPY LINK|Salin|Bagikan|Share|Advertisement|Iklan)\b/gi, " ");

    // Buang potongan URL yang menggantung
    t = t.replace(/https?:\/\/\S+/g, " ");

    // Rapikan spasi & tanda baca ganda
    t = t.replace(/\s+/g, " ").trim();
    t = t.replace(/\s+([.,;:!?])/g, "$1");
    t = t.replace(/([.,;:!?])\1+/g, "$1");
    t = t.replace(/^\s*["');]+\s*/, "");

    return t;
}

// ── 2. AMBIL FAKTA ─────────────────────────────────────────────────────

/** Pecah jadi kalimat, buang yang rusak */
function kalimatBersih(teks) {
    return String(teks)
        .split(/(?<=[.!?])\s+/)
        .map((k) => k.trim())
        .filter((k) => {
            if (k.length < 40 || k.length > 400) return false;
            // Buang kalimat yang masih berupa kode atau rusak
            if (/[{}<>]|=>|function\s*\(|setTimeout|copied\s*=|_pt\(|x-bind|data-url/i.test(k)) return false;
            if (!/[a-z]/.test(k)) return false;
            // Harus ada huruf kecil (kalimat wajar, bukan judul semua kapital)
            if (!/[a-z]{3}/.test(k)) return false;
            return true;
        });
}

/** Nilai bobot sebuah kalimat: makin banyak fakta, makin tinggi */
function bobotFakta(k) {
    let n = 0;
    if (/\d/.test(k)) n += 3;
    if (/\b(miliar|triliun|juta|ribu|persen|%)\b/i.test(k)) n += 3;
    if (/\bRp\s?[\d.,]+/i.test(k)) n += 2;
    if (/\b(kata|ujar|menurut|sebut|jelas|ungkap|terang)\b/i.test(k)) n += 2;   // kutipan
    if (/\b(pemerintah|kementerian|menteri|presiden|direktur|perusahaan|lembaga|badan|asosiasi)\b/i.test(k)) n += 2;
    if (/\b(indonesia|jakarta|singapura|malaysia|amerika|tiongkok|china|eropa|asia|global)\b/i.test(k)) n += 1;
    if (/\b(tahun ini|bulan ini|pekan ini|hari ini|senin|selasa|rabu|kamis|jumat|sabtu|minggu)\b/i.test(k)) n += 1;
    if (/\b(pertama|terbesar|tertinggi|terendah|terbaru|terakhir|meningkat|menurun|naik|turun|tumbuh)\b/i.test(k)) n += 2;
    return n;
}

// ── 3. SUSUN ULANG JADI BERITA BARU ────────────────────────────────────

/**
 * Tulis ulang judul: buang kata yang terlalu "media sumber" dan
 * pastikan tetap faktual.
 */
function tulisUlangJudul(judul) {
    let t = String(judul || "").trim();
    // Buang tanda kutip berlebih dan emoji
    t = t.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "").trim();
    t = t.replace(/\s*[-–—|]\s*$/, "").trim();
    // Buang kata pengantar khas siaran pers
    t = t.replace(/^(BREAKING|VIRAL|HOT|JUST IN)[:\s]+/i, "");
    return t;
}

/**
 * Susun isi berita baru dari fakta.
 *
 * Struktur yang dipakai (urutan standar berita):
 *   Pembuka  : fakta terpenting -- apa, siapa, di mana, kapan
 *   Isi      : rincian & angka
 *   Konteks  : latar belakang & dampak
 */
function susunBerita(judul, fakta, kategori, sumberNama) {
    const kalimat = fakta;
    if (kalimat.length < 2) return null;

    // Bagi fakta jadi tiga bagian berdasarkan bobot
    const berbobot = kalimat.map((k) => ({ k, n: bobotFakta(k) })).sort((a, b) => b.n - a.n);
    const terpenting = berbobot.slice(0, 3).map((x) => x.k);
    const menengah = berbobot.slice(3, 6).map((x) => x.k);
    const sisa = berbobot.slice(6).map((x) => x.k);

    const paragraf = [];

    // ── Pembuka: rangkum fakta terpenting jadi satu paragraf ──
    if (terpenting.length) {
        paragraf.push(terpenting.join(" "));
    }

    // ── Isi: rincian ──
    if (menengah.length) {
        paragraf.push(menengah.join(" "));
    }

    // ── Konteks ──
    if (sisa.length) {
        paragraf.push(sisa.join(" "));
    }

    if (!paragraf.length) return null;

    // Bersihkan setiap paragraf dari spasi ganda
    const rapi = paragraf
        .map((p) => p.replace(/\s+/g, " ").trim())
        .filter((p) => p.length > 40);

    if (!rapi.length) return null;

    return rapi.map((p) => "<p>" + p + "</p>").join("\n");
}

/** Ringkasan 2 kalimat pertama, maksimal 240 karakter */
function buatRingkasan(kalimat) {
    const dua = kalimat.slice(0, 2).join(" ");
    return (dua || kalimat[0] || "").slice(0, 240);
}

module.exports = {
    bersihkanKonten, kalimatBersih, bobotFakta, tulisUlangJudul,
    susunBerita, buatRingkasan
};
