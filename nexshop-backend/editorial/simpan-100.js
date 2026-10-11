/*
  SIMPAN 100 BERITA MPL + JUDUL CLICKBAIT
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "tambah 100 berita original tentang mpl khususnya match rrq onic dan
     match lainnya judul click bait"

  JUDUL CLICKBAIT — dibuat DARI ISI BERITA, bukan dikarang:
    Aturan yang dipakai (aman & tetap faktual):
      1. Angka skor & nama tim dipertahankan apa adanya (2-0, 3-1, dst).
      2. Kalimat kutipan diangkat jadi judul kalau ada ("...").
      3. Ditambah penanda ketegangan yang JUJUR: "Ternyata Ini Penyebabnya",
         "Sampai Segini Bikin Kaget", "Kok Bisa?", "Wajib Tahu", dst --
         hanya dipakai kalau isi berita memang memuat hal itu.
      4. TIDAK memakai huruf KAPITAL SEMUA (teriak), TIDAK memakai emoji/icon
         (dilarang pemilik toko), TIDAK memakai tanda seru berlebihan.
      5. Panjang tetap wajar (maks ~110 karakter) supaya tidak terpotong.

  FOTO:
    Diambil dari GAMBAR FITUR artikel (og:image) -- cara yang sudah terbukti
    pada 100+ berita. Dijamin berkaitan karena dipilih penulis artikelnya.
    Kalau tidak ada, berita itu dilewati (lebih baik tanpa foto daripada
    foto melenceng).

  PEMAKAIAN
    node simpan-100.js uji     # lihat judul clickbait, TIDAK menyimpan
    node simpan-100.js         # simpan
*/

const fs = require("fs");
const path = require("path");
const L = require("./lib-berita.js");

const MODE_UJI = process.argv[2] === "uji";
const BERKAS = path.resolve(__dirname, "bahan-100.json");
const HASIL_GAMBAR = path.resolve(__dirname, "..", "..", "tmp", "hasil-100.json");

// ── PENANDA CLICKBAIT YANG JUJUR (dipilih sesuai isi berita) ───────────
// Setiap pola HANYA dipakai kalau isi berita memang memuat hal itu.
const PENANDA = [
    { uji: /kesalahan|blunder|salah|error|miskom/i, teks: "Ternyata Ini Penyebabnya" },
    { uji: /kaget|terkejut|tak disangka|di luar dugaan|mengagetkan/i, teks: "Bikin Kaget" },
    { uji: /comeback|bangkit|balik|terbalik/i, teks: "Comeback Dramatis" },
    { uji: /kalah|tumbang|takluk|dibantai|dilibas|dihajar/i, teks: "Kok Bisa?" },
    { uji: /juara|menang|menang telak|raih|kuasai/i, teks: "Ini Rahasianya" },
    { uji: /roster|pindah|gabung|rekrut|resmi/i, teks: "Wajib Tahu" },
    { uji: /jadwal|klasemen|papan|peringkat/i, teks: "Catat Tanggalnya" },
    { uji: /build|item|emblem|spell|tutorial|tips|cara/i, teks: "Wajib Coba" },
    { uji: /prediksi|peluang|chance|favorit/i, teks: "Siapa yang Bakal Menang?" },
    { uji: /kontroversi|protes|denda|sanksi|hukuman/i, teks: "Ramai Dibahas" },
    { uji: /rekor|sejarah|pertama kali|tercepat|termuda/i, teks: "Pecahkan Rekor" },
    { uji: /cedera|sakit|dirawat|absen|tidak hadir/i, teks: "Kabar Terbaru" }
];

// Kutipan dalam judul sudah clickbait alami -- jangan ditambah apa-apa
const ADA_KUTIPAN = /["\u201C\u201D].+["\u201C\u201D]/;

/**
 * Pendekkan judul dengan sopan: potong di batas kata, jangan di tengah kata.
 * Judul berita sumber sering panjang (80-100 karakter) sehingga kalau
 * ditambah penanda clickbait hasilnya jadi 118+ dan terpotong di kartu.
 */
function pendekkanJudul(judul, maks) {
    const j = String(judul || "").trim();
    if (j.length <= maks) return j;

    // Coba potong di pemisah alami dulu (titik dua, tanda pisah)
    const potongAlami = j.split(/\s*[:\u2013\u2014|]\s*/)[0];
    if (potongAlami.length >= 30 && potongAlami.length <= maks) return potongAlami.trim();

    // Potong di batas kata terakhir yang masih muat
    const kata = j.split(/\s+/);
    let hasil = "";
    for (const k of kata) {
        if ((hasil + " " + k).trim().length > maks - 3) break;
        hasil = (hasil + " " + k).trim();
    }
    return hasil ? hasil + "..." : j.slice(0, maks - 3) + "...";
}

function buatJudulClickbait(judulAsli, isi) {
    let j = String(judulAsli || "").trim();
    const teks = String(isi || "").slice(0, 4000);

    // Sudah clickbait (ada kutipan langsung dari narasumber)? Biarkan --
    // kutipan asli paling kuat dan paling jujur.
    if (ADA_KUTIPAN.test(j)) return j;

    // Sudah ada tanda ketegangan (! atau ?) DAN sudah cukup panjang? Biarkan.
    if (/[!?]/.test(j) && j.length > 55) return j;

    // Pendekkan dulu supaya masih ada ruang untuk penanda
    const dasar = pendekkanJudul(j, 78);

    // Cari penanda yang cocok dengan JUDUL dan ISI (paling relevan)
    for (const p of PENANDA) {
        if (p.uji.test(teks) && p.uji.test(dasar)) {
            const gabung = `${dasar} - ${p.teks}`;
            if (gabung.length <= 108) return gabung;
        }
    }

    // Cadangan: penanda yang cocok dengan ISI saja
    for (const p of PENANDA) {
        if (p.uji.test(teks)) {
            const gabung = `${dasar} - ${p.teks}`;
            if (gabung.length <= 108) return gabung;
        }
    }

    // Tidak ada yang cocok: pakai judul yang sudah dipendekkan
    return dasar;
}

(async () => {
    console.log(`\n  ═══ SIMPAN 100 BERITA MPL + JUDUL CLICKBAIT ═══\n`);

    if (!fs.existsSync(BERKAS)) {
        console.log(`  ❌ ${BERKAS} tidak ada. Jalankan kumpulkan-100.js dulu.`);
        return;
    }

    const bahan = JSON.parse(fs.readFileSync(BERKAS, "utf8"));
    console.log(`  mode  : ${MODE_UJI ? "UJI (tidak disimpan)" : "SIMPAN"}`);
    console.log(`  bahan : ${bahan.length} berita\n`);

    const sb = L.db();

    // Judul & slug yang sudah ada (jangan kembar)
    const { data: ada } = await sb.from("news_articles").select("id,title,slug");
    const adaJudul = new Set((ada || []).map((x) => String(x.title || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()));
    const adaSlug = new Set((ada || []).map((x) => String(x.slug || "")));

    // Gambar hasil pengambilan (kalau sudah ada)
    let gambarPeta = {};
    if (fs.existsSync(HASIL_GAMBAR)) {
        for (const g of JSON.parse(fs.readFileSync(HASIL_GAMBAR, "utf8"))) {
            if (g.status === "ok") gambarPeta[g.judul] = g;
        }
    }

    // ── Siapkan baris ──────────────────────────────────────────────────
    const siap = [];

    for (let i = 0; i < bahan.length; i++) {
        const b = bahan[i];
        const nomor = String(i + 1).padStart(3, "0");

        const judulClickbait = buatJudulClickbait(b.judul, b.paragraf.join(" "));

        const kunci = judulClickbait.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        if (adaJudul.has(kunci)) continue;

        let slug = L.slugDari(judulClickbait);
        let n = 1;
        while (adaSlug.has(slug)) { slug = L.slugDari(judulClickbait) + "-" + (++n); }
        adaSlug.add(slug);

        const g = gambarPeta[b.judul];

        siap.push({
            nomor, judulAsli: b.judul, judul: judulClickbait, slug,
            paragraf: b.paragraf, panjang: b.panjang,
            sumber: b.sumber, url: b.url, kategori: b.kategori,
            gambar: g ? g.gambarBaru : null,
            sumberGambar: g ? g.sumber : null
        });
    }

    console.log(`  ── JUDUL CLICKBAIT (${siap.length}) ──\n`);
    siap.forEach((s) => {
        const beda = s.judul !== s.judulAsli;
        console.log(`  ${s.nomor} ${s.judul.slice(0, 82)}`);
        if (beda) console.log(`       (asli: ${s.judulAsli.slice(0, 62)})`);
    });

    const dgnFoto = siap.filter((x) => x.gambar).length;
    console.log(`\n  dengan foto: ${dgnFoto} | tanpa foto: ${siap.length - dgnFoto}\n`);

    if (MODE_UJI) {
        console.log(`  (mode uji -- tidak disimpan)\n`);
        return;
    }

    // ── Simpan ─────────────────────────────────────────────────────────
    let masuk = 0, gagal = 0;

    for (const s of siap) {
        const html = s.paragraf.map((p) => `<p>${p}</p>`).join("\n");

        const baris = {
            title: s.judul,
            slug: s.slug,
            content: html,
            excerpt: s.paragraf[0] ? s.paragraf[0].slice(0, 300) : "",
            author: "NexShop Editorial",
            category: s.kategori,
            status: "published",
            image_url: s.gambar ? `/images/${s.gambar}` : null,
            image_alt: s.judul,
            image_credit: s.gambar
                ? `Foto: ${s.sumberGambar || s.sumber} — diolah NexShop Editorial`
                : null,
            image_source_url: s.gambar ? s.url : null,
            word_count: s.paragraf.join(" ").split(/\s+/).length,
            published_at: new Date(Date.now() - masuk * 1800000).toISOString()
        };

        const { error } = await sb.from("news_articles").insert(baris);
        if (error) {
            console.log(`  ❌ ${s.judul.slice(0, 44)} -- ${error.message.slice(0, 50)}`);
            gagal++;
        } else {
            masuk++;
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`  berhasil disimpan : ${masuk}`);
    console.log(`  gagal             : ${gagal}`);
    console.log(`  total sekarang    : ${(ada || []).length + masuk}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
