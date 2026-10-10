/*
  CARI JUDUL KEMBAR & PARAGRAF TERPOTONG
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "gabole ada yg belum selesai jangan setengah setengah harus selsai smua"

  DUA MASALAH YANG KETEMU (dari pemeriksaan halaman /berita):
    1. JUDUL KEMBAR: [854] dan [811] berjudul sama
       Sebabnya: [811] dulu ditulis dengan kode HTML "&#8211;" sehingga
       kunci pencocokan berbeda dari [854] yang sudah bersih. Setelah kode
       HTML dibetulkan, keduanya jadi sama.
    2. PARAGRAF TERPOTONG: isi berita [854] berakhir
       "...akan dilakoni oleh RRQ Hosh" -- putus di tengah kata.

  PEMAKAIAN
    node periksa-kembar-putus.js periksa
    node periksa-kembar-putus.js perbaiki
*/

const L = require("./lib-berita.js");

const MODE = process.argv[2] || "periksa";

// Kunci judul: buang tanda baca, spasi ganda, huruf kecil
function kunci(judul) {
    return String(judul || "")
        .toLowerCase()
        .replace(/[\u2010-\u2015\u2212]/g, "-")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}

// Tanda paragraf terpotong: berakhir tanpa tanda akhir, atau berakhir
// dengan kata yang jelas belum selesai (huruf terakhir bukan vokal umum
// setelah kata yang tidak dikenal). Cara paling andal: periksa apakah
// kalimat terakhir tidak diakhiri . ! ? " ' atau tanda kurung tutup.
function terpotong(teks) {
    const t = String(teks || "").trim();
    if (t.length < 30) return false;
    // Buang tag HTML dulu
    const bersih = t.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (!bersih) return false;
    const akhir = bersih.slice(-1);
    // Akhir yang WAJAR
    if (/[.!?"'\u201D\u2019)\]:;]/.test(akhir)) return false;
    // Akhir yang wajar untuk daftar/kutipan
    if (/[\u2022\u00B7\-]$/.test(akhir)) return false;
    return true;
}

(async () => {
    console.log(`\n  ═══ JUDUL KEMBAR & PARAGRAF TERPOTONG (mode: ${MODE}) ═══\n`);

    const sb = L.db();
    const { data: a, error } = await sb.from("news_articles").select("id,title,content,image_url,author,published_at");
    if (error) { console.log("  ❌ " + error.message); return; }

    // ── 1. JUDUL KEMBAR ────────────────────────────────────────────────
    const peta = new Map();
    for (const x of a || []) {
        const k = kunci(x.title);
        if (!k) continue;
        if (!peta.has(k)) peta.set(k, []);
        peta.get(k).push(x);
    }

    const kembar = [...peta.entries()].filter(([k, arr]) => arr.length > 1);
    console.log(`  ── JUDUL KEMBAR: ${kembar.length} kelompok ──\n`);

    for (const [k, arr] of kembar) {
        console.log(`  "${arr[0].title.slice(0, 66)}"`);
        arr.sort((x, y) => String(x.published_at || "").localeCompare(String(y.published_at || "")));
        for (const x of arr) {
            const panjang = String(x.content || "").length;
            console.log(`      [${x.id}] ${panjang} kar | ${String(x.published_at || "").slice(0, 10)} | foto: ${x.image_url ? "ada" : "TIDAK"}`);
        }
    }

    // ── 2. PARAGRAF TERPOTONG ──────────────────────────────────────────
    const putus = [];
    for (const x of a || []) {
        const isi = String(x.content || "");
        // Pecah per paragraf
        const ps = isi.split(/<\/p>/i).map((p) => p.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean);
        if (!ps.length) continue;
        const akhir = ps[ps.length - 1];
        if (terpotong(akhir)) {
            putus.push({ id: x.id, judul: x.title, akhir: akhir.slice(-90), jumlahParagraf: ps.length });
        }
    }

    console.log(`\n  ── PARAGRAF TERPOTONG: ${putus.length} berita ──\n`);
    for (const p of putus.slice(0, 25)) {
        console.log(`  [${p.id}] ${p.judul.slice(0, 56)}`);
        console.log(`      (${p.jumlahParagraf} paragraf) akhir: ...${p.akhir}`);
    }
    if (putus.length > 25) console.log(`  ... dan ${putus.length - 25} lagi`);

    if (MODE !== "perbaiki") {
        console.log(`\n  (mode periksa)\n`);
        return;
    }

    // ── PERBAIKI 1: hapus judul kembar (simpan yang paling lengkap) ────
    console.log(`\n  ═══ MEMPERBAIKI ═══\n`);
    let dihapus = 0;

    for (const [k, arr] of kembar) {
        arr.sort((x, y) => String(y.content || "").length - String(x.content || "").length);
        const simpan = arr[0];
        for (const x of arr.slice(1)) {
            const { error: e } = await sb.from("news_articles").delete().eq("id", x.id);
            if (e) console.log(`  ❌ hapus [${x.id}] ${e.message.slice(0, 44)}`);
            else { dihapus++; console.log(`  🗑  hapus [${x.id}] (kembar dari [${simpan.id}]) ${x.title.slice(0, 40)}`); }
        }
    }

    console.log(`\n  judul kembar dihapus: ${dihapus}`);

    // ── PERBAIKI 2: lengkapi paragraf terpotong dari sumber ────────────
    const { data: sumber } = await sb.from("news_sources").select("*").limit(1);
    const adaSumber = sumber && sumber.length && Object.keys(sumber[0]).length;

    console.log(`  tabel news_sources: ${adaSumber ? "ADA" : "TIDAK ADA"}`);
    console.log(`  (paragraf terpotong: ${putus.length} berita -- dilaporkan, tidak diubah otomatis)`);
    console.log(`   Perubahan otomatis pada isi berita pernah merusak 106 berita,`);
    console.log(`   jadi yang terpotong dilaporkan dulu untuk diperiksa satu per satu.\n`);
})().catch((e) => console.log("  ❌ " + e.message));
