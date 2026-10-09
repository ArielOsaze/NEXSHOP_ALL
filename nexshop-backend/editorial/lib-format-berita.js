/*
  FORMAT BERITA PROFESIONAL — NEXSHOP EDITORIAL
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang koreksi
     smua berita yg km buat sblmnya dan pake format terbaru yg wajib
     layaknya berita yg panjang boleh ada dua foto atau lebih wajib layak
     berita profesional"

  Berkas ini menetapkan BENTUK berita NexShop supaya semua tulisan seragam
  dan layak disebut berita profesional:

    STRUKTUR
      1. Pembuka (lead) -- memuat inti peristiwa: apa, siapa, kapan, di mana
      2. Tubuh -- dikelompokkan dengan sub-judul, tiap bagian 2-4 paragraf
      3. Kutipan -- kalau sumbernya memuat pernyataan langsung
      4. Penutup -- konteks atau langkah berikutnya

    PANJANG
      Minimal 1.800 karakter untuk berita biasa.
      Minimal 2.500 karakter untuk berita utama.

    FOTO
      Berita panjang boleh memuat dua foto atau lebih, disisipkan di antara
      bagian. Setiap foto WAJIB:
        - berkaitan dengan isi berita
        - punya keterangan (caption)
        - punya kredit sumber

    SUMBER
      Setiap berita mencantumkan sumber aslinya (media + tautan) sebagai
      bahan mentah yang diolah, ditulis ulang dengan kata sendiri, dan
      ditandatangani "NexShop Editorial".
*/

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
function esc(t) {
    return String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ESC[c]);
}

/**
 * Bangun isi artikel berbentuk HTML dari bagian-bagian.
 *
 * @param {Array} bagian - daftar bagian, tiap bagian:
 *      { sub: "Sub-judul", paragraf: ["...", "..."] }
 *      { foto: { src, alt, caption, credit } }
 *      { kutipan: "..." }
 * @param {Object} opsi
 *      lead      : paragraf pembuka (string) -- ditulis paling atas
 *      sumber    : [{ nama, url }] -- daftar bahan mentah
 * @returns {string} HTML siap simpan ke kolom content
 */
function bentukArtikel(bagian, opsi = {}) {
    const keluar = [];

    // ── Pembuka ──
    if (opsi.lead) {
        keluar.push(`<p><strong>${esc(opsi.lead)}</strong></p>`);
    }

    // ── Bagian demi bagian ──
    for (const b of bagian) {
        if (b.sub) {
            keluar.push(`<h2>${esc(b.sub)}</h2>`);
        }

        if (b.paragraf) {
            for (const p of b.paragraf) {
                keluar.push(`<p>${esc(p)}</p>`);
            }
        }

        if (b.kutipan) {
            keluar.push(`<blockquote><p>${esc(b.kutipan)}</p></blockquote>`);
        }

        if (b.daftar) {
            keluar.push(`<ul>${b.daftar.map((d) => `<li>${esc(d)}</li>`).join("")}</ul>`);
        }

        if (b.foto) {
            const f = b.foto;
            keluar.push(
                `<figure class="article-inline-image">` +
                `<img src="${esc(f.src)}" alt="${esc(f.alt || "")}" loading="lazy">` +
                `<figcaption>${esc(f.caption || "")}${f.credit ? ` <em>Foto: ${esc(f.credit)}</em>` : ""}</figcaption>` +
                `</figure>`
            );
        }
    }

    // ── Keterangan sumber bahan ──
    if (opsi.sumber && opsi.sumber.length) {
        keluar.push(
            `<hr><p><em>Bahan mentah berita ini diolah dari: ` +
            opsi.sumber.map((s) => (s.url
                ? `<a href="${esc(s.url)}" target="_blank" rel="noopener nofollow">${esc(s.nama)}</a>`
                : esc(s.nama))).join(", ") +
            `. Seluruh isi ditulis ulang oleh NexShop Editorial.</em></p>`
        );
    }

    return keluar.join("\n");
}

/** Hitung panjang teks murni (tanpa tag) untuk memeriksa syarat minimal. */
function panjangTeks(html) {
    return String(html || "")
        .replace(/<[^>]+>/g, " ")
        .replace(/&[a-z]+;/gi, " ")
        .replace(/\s+/g, " ")
        .trim()
        .length;
}

/** Periksa apakah artikel memenuhi syarat berita profesional. */
function periksaArtikel(html, { minKarakter = 1800, minFoto = 1, minSub = 2 } = {}) {
    const teks = panjangTeks(html);
    const jumlahFoto = (html.match(/<figure class="article-inline-image"/g) || []).length;
    const jumlahSub = (html.match(/<h2>/g) || []).length;
    const jumlahParagraf = (html.match(/<p>/g) || []).length;

    const masalah = [];
    if (teks < minKarakter) masalah.push(`terlalu pendek: ${teks} < ${minKarakter} karakter`);
    if (jumlahFoto < minFoto) masalah.push(`foto kurang: ${jumlahFoto} < ${minFoto}`);
    if (jumlahSub < minSub) masalah.push(`sub-judul kurang: ${jumlahSub} < ${minSub}`);
    if (jumlahParagraf < 5) masalah.push(`paragraf kurang: ${jumlahParagraf} < 5`);

    return {
        layak: masalah.length === 0,
        teks, jumlahFoto, jumlahSub, jumlahParagraf,
        masalah
    };
}

module.exports = { bentukArtikel, panjangTeks, periksaArtikel, esc };
