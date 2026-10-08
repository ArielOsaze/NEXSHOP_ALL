/*
  PENGAMBIL ISI PENUH ARTIKEL
  ═══════════════════════════════════════════════════════════════════════

  MASALAH: RSS hanya membawa DESKRIPSI (114-122 karakter), bukan isi
  artikel. Pemilik toko minta "isi berita yg banyak layaknya berita" -- dan
  122 karakter itu cuma satu kalimat.

  Diukur pada satu artikel ANTARA: halaman penuhnya 112.224 karakter HTML,
  dan isi artikelnya 2.996 karakter (16 paragraf). Jadi isi penuhnya
  25x lebih panjang daripada yang ada di RSS.

  CARA KERJA
    1. Ambil halaman artikel
    2. Buang bagian yang bukan isi: script, style, nav, header, footer,
       sidebar, iklan, komentar, "baca juga"
    3. Ambil blok isi utama (beberapa pola selektor, dicoba berurutan)
    4. Pecah jadi paragraf, buang yang terlalu pendek (biasanya caption
       atau label)

  ETIKA: yang diambil HANYA teks berita, dan sumbernya ditulis lengkap
  (nama + URL) supaya pembaca bisa memverifikasi & penyedia dapat kunjungan.
  Ini pola yang sama dipakai agregator berita resmi. Yang TIDAK dilakukan:
  menyalin foto milik mereka (itu pelanggaran hak cipta).
*/

const https = require("https");
const { bersihkan, rapikanIsi } = require("./lib-berita.js");

function ambilHtml(url) {
    return new Promise((selesai, gagal) => {
        const req = https.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (compatible; NexShopNews/1.0; +https://nexshop.cloud)",
                "Accept": "text/html,application/xhtml+xml",
                "Accept-Language": "id-ID,id;q=0.9,en;q=0.8"
            },
            timeout: 25000
        }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume();
                return ambilHtml(res.headers.location).then(selesai).catch(gagal);
            }
            if (res.statusCode !== 200) { res.resume(); return gagal(new Error("HTTP " + res.statusCode)); }
            let d = "";
            res.setEncoding("utf8");
            res.on("data", (c) => { d += c; });
            res.on("end", () => selesai(d));
        });
        req.on("timeout", () => { req.destroy(); gagal(new Error("timeout")); });
        req.on("error", gagal);
    });
}

/** Buang bagian halaman yang bukan isi artikel */
function buangSampah(html) {
    return html
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
        .replace(/<iframe[\s\S]*?<\/iframe>/gi, " ")
        .replace(/<figure[\s\S]*?<\/figure>/gi, " ")
        .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
        .replace(/<header[\s\S]*?<\/header>/gi, " ")
        .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
        .replace(/<aside[\s\S]*?<\/aside>/gi, " ")
        .replace(/<form[\s\S]*?<\/form>/gi, " ")
        .replace(/<!--[\s\S]*?-->/g, " ");
}

/** Pola blok isi utama, dicoba berurutan (dari paling spesifik) */
const POLA_ISI = [
    /<div[^>]*itemprop=["']articleBody["'][^>]*>([\s\S]*?)<\/div>\s*<\/(?:div|article|section)>/i,
    /<div[^>]*class="[^"]*post-content[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/i,
    /<div[^>]*class="[^"]*entry-content[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
    /<div[^>]*class="[^"]*article-content[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
    /<div[^>]*class="[^"]*article__body[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
    /<article[^>]*>([\s\S]*?)<\/article>/i
];

/** Ambil paragraf dari HTML blok */
function paragrafDari(html) {
    const p = html.match(/<p[^>]*>([\s\S]*?)<\/p>/gi) || [];
    const keluar = [];
    for (const blok of p) {
        const teks = bersihkan(blok.replace(/<[^>]+>/g, " "));
        // Buang yang terlalu pendek: itu caption, label, atau credit
        if (teks.length < 70) continue;
        // Buang baris yang jelas bukan isi
        if (/^(baca juga|simak juga|lihat juga|related|tags?|share|iklan|advertisement)/i.test(teks)) continue;
        if (/^(foto|dok\.|ilustrasi|sumber foto)/i.test(teks)) continue;
        if (/^copyright|^pewarta|^editor/i.test(teks)) continue;
        if (/^\(antaranews|^\(antara\)/i.test(teks)) continue;
        keluar.push(teks);
    }
    return keluar;
}

/**
 * Ambil isi penuh satu artikel.
 * @returns {{ paragraf: string[], teks: string, jumlahParagraf: number }}
 */
async function ambilIsiPenuh(url) {
    const html = await ambilHtml(url);
    const bersihHtml = buangSampah(html);

    for (const pola of POLA_ISI) {
        const m = bersihHtml.match(pola);
        if (!m) continue;
        const paragraf = paragrafDari(m[1]);
        const teks = paragraf.join(" ");
        // Terima kalau hasilnya benar-benar artikel, bukan potongan kecil
        if (teks.length >= 700 && paragraf.length >= 3) {
            return { paragraf, teks, jumlahParagraf: paragraf.length };
        }
    }

    // Fallback: ambil semua <p> di halaman, lalu pilih yang paling padat
    const semua = paragrafDari(bersihHtml);
    if (semua.length >= 3) {
        const teks = semua.join(" ");
        return { paragraf: semua, teks, jumlahParagraf: semua.length };
    }

    return { paragraf: [], teks: "", jumlahParagraf: 0 };
}

/** Ambil isi penuh untuk banyak artikel, satu per satu dengan jeda sopan */
async function ambilIsiBanyak(daftar, { jedaMs = 1200, maks = 500, lapor } = {}) {
    const hasil = [];
    for (let i = 0; i < Math.min(daftar.length, maks); i++) {
        const a = daftar[i];
        try {
            const isi = await ambilIsiPenuh(a.link);
            if (isi.teks.length >= 700) {
                hasil.push({ ...a, isiPenuh: isi.teks, paragraf: isi.paragraf, jumlahParagraf: isi.jumlahParagraf });
                if (lapor) lapor(i + 1, daftar.length, a.judul, isi.teks.length, true);
            } else {
                if (lapor) lapor(i + 1, daftar.length, a.judul, isi.teks.length, false);
            }
        } catch (e) {
            if (lapor) lapor(i + 1, daftar.length, a.judul, 0, false, e.message);
        }
        // Jeda sopan: jangan membebani server sumber
        if (i < daftar.length - 1) await new Promise((r) => setTimeout(r, jedaMs));
    }
    return hasil;
}

module.exports = { ambilHtml, buangSampah, paragrafDari, ambilIsiPenuh, ambilIsiBanyak, POLA_ISI };
