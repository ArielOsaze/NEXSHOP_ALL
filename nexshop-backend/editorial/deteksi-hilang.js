/*
  DETEKSI BERITA YANG KEHILANGAN ISI — BANDINGKAN DENGAN SUMBER
  ═══════════════════════════════════════════════════════════════════════

  KENAPA CARA SEBELUMNYA SALAH:
    Pendeteksi "paragraf < 5" hanya menangkap 9 berita. Padahal skrip yang
    merusak (`bersihkan-daftar-terkait.js`) mengubah 59 berita. Berita yang
    punya 8 paragraf dan kehilangan 1 paragraf tetap lolos pendeteksi itu.

  CARA YANG BENAR:
    Bandingkan isi berita sekarang dengan ISI SUMBER ASLINYA.
    Kalau isi berita jauh lebih pendek dari yang seharusnya, berarti ada
    yang hilang.

    Patokan: berita NexShop Editorial ditulis ulang dari sumber, dan
    panjangnya biasanya 60-120% panjang teks sumber (tanpa sampah).

    Kalau berita sekarang < 55% dari panjang sumber -> ada yang hilang,
    perlu dipulihkan.

  Skrip ini HANYA MEMERIKSA (tidak mengubah apa pun), supaya keputusan
  bisa diambil dengan melihat angka nyata.
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

/** Ambil isi halaman jadi teks biasa. */
async function ambilHalaman(url, timeoutMs = 22000) {
    const kendali = new AbortController();
    const waktu = setTimeout(() => kendali.abort(), timeoutMs);
    try {
        const r = await fetch(url, {
            signal: kendali.signal,
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
                "Accept-Language": "id-ID,id;q=0.9"
            }
        });
        clearTimeout(waktu);
        if (!r.ok) return null;
        const html = await r.text();
        return html
            .replace(/<script[\s\S]*?<\/script>/gi, " ")
            .replace(/<style[\s\S]*?<\/style>/gi, " ")
            .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
            .replace(/<[^>]+>/g, " ")
            .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
            .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
            .replace(/\s+/g, " ").trim();
    } catch (e) {
        clearTimeout(waktu);
        return null;
    }
}

/** Panjang isi berita (tanpa tag & tanpa penutup). */
function panjangIsi(teks) {
    return String(teks || "")
        .replace(/<figure[\s\S]*?<\/figure>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/Bahan mentah berita ini diolah dari[\s\S]*$/i, " ")
        .replace(/\s+/g, " ").trim().length;
}

/** Buang bagian yang bukan isi berita dari halaman sumber. */
function bersihkanSumber(teks) {
    if (!teks) return "";
    return teks
        .replace(/Membuat ringkasan dengan AI\s*/gi, " ")
        .replace(/Most Popular[\s\S]*$/i, " ")
        .replace(/Berita Lainnya[\s\S]*$/i, " ")
        .replace(/Artikel Terkait[\s\S]*$/i, " ")
        .replace(/Rekomendasi[\s\S]*$/i, " ")
        .replace(/\s+/g, " ").trim();
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ DETEKSI BERITA YANG KEHILANGAN ISI ═══\n`);
    console.log(`  (membandingkan isi berita dengan panjang sumber aslinya)\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content").order("id");

    const berita = semua || [];

    const { data: sumber } = await sb.from("news_sources")
        .select("article_id,source_url,source_name");

    const petaSumber = new Map();
    for (const s of sumber || []) petaSumber.set(s.article_id, s);

    const perluPulih = [];
    const tidakAdaSumber = [];
    let diperiksa = 0;

    for (const b of berita) {
        const s = petaSumber.get(b.id);
        if (!s || !s.source_url) { tidakAdaSumber.push(b.id); continue; }

        const panjangBerita = panjangIsi(b.content);

        const halaman = await ambilHalaman(s.source_url);
        if (!halaman) continue;

        const panjangSumber = bersihkanSumber(halaman).length;
        if (panjangSumber < 400) continue;   // sumber terlalu pendek, lewati

        diperiksa++;

        const rasio = panjangBerita / panjangSumber;

        // Kalau berita < 55% panjang sumber -> ada yang hilang
        if (rasio < 0.55) {
            perluPulih.push({
                id: b.id,
                judul: b.title,
                panjangBerita,
                panjangSumber,
                rasio: Math.round(rasio * 100)
            });
        }

        if (diperiksa % 30 === 0) process.stdout.write(`  ... ${diperiksa} berita diperiksa\r`);
    }

    console.log(`\n  berita diperiksa : ${diperiksa}`);
    console.log(`  tanpa URL sumber : ${tidakAdaSumber.length}`);
    console.log(`  PERLU DIPULIHKAN : ${perluPulih.length}\n`);

    perluPulih.sort((a, b) => a.rasio - b.rasio);
    perluPulih.slice(0, 30).forEach((x) =>
        console.log(`    [${x.id}] ${String(x.rasio).padStart(3)}%  berita ${String(x.panjangBerita).padStart(5)} vs sumber ${String(x.panjangSumber).padStart(5)}  ${x.judul.slice(0, 40)}`));

    // Simpan daftar untuk dipakai skrip pemulihan
    require("fs").writeFileSync(__dirname + "/perlu-pulih.json",
        JSON.stringify(perluPulih.map((x) => x.id), null, 2), "utf8");

    console.log(`\n  daftar disimpan ke editorial/perlu-pulih.json\n`);
})().catch((e) => console.log("  ❌ " + e.message));
