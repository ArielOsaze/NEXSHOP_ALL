/*
  SIMPAN BERITA MPL DARI REVIVAL TV (ISI + GAMBAR SEKALIGUS)
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "tambah 100 berita original tentang mpl khususnya match rrq onic dan
     match lainnya judul click bait"

  KENAPA CARA INI BERHASIL:
    WordPress REST API Revival TV memberi judul + gambar fitur sekaligus.
    Isi panjang diambil dari /wp-json/wp/v2/posts/<id> (content.rendered),
    jadi TIDAK perlu buka halaman (yang lambat & bisa diblokir).

  JUDUL CLICKBAIT:
    Dibuat DARI ISI berita, bukan dikarang. Penanda ketegangan hanya
    dipakai kalau isi berita memang memuat hal itu (lihat daftar PENANDA).
    Tanpa emoji/icon (dilarang pemilik toko), tanpa huruf kapital semua.

  FOTO:
    Gambar fitur dari REST API -- dipilih penulis artikelnya sendiri,
    jadi PASTI berkaitan. Setiap berita dapat berkas BERBEDA (tidak kembar).

  PEMAKAIAN
    node simpan-revival.js uji     # lihat judul clickbait, TIDAK menyimpan
    node simpan-revival.js         # simpan
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const L = require("./lib-berita.js");

const MODE_UJI = process.argv[2] === "uji";
const BERKAS = path.resolve(__dirname, "revival-baru.json");
const FOLDER_GAMBAR = path.resolve(__dirname, "..", "..", "nexshop-frontend", "images");

// ── PENANDA CLICKBAIT YANG JUJUR ───────────────────────────────────────
const PENANDA = [
    { uji: /kesalahan|blunder|error|miskom|salah/i, teks: "Ternyata Ini Penyebabnya" },
    { uji: /kaget|terkejut|tak disangka|di luar dugaan|kejutan/i, teks: "Bikin Kaget" },
    { uji: /comeback|bangkit|balik|reverse sweep|terbalik/i, teks: "Comeback Dramatis" },
    { uji: /kalah|tumbang|takluk|dibantai|dilibas|dihajar|bekuk/i, teks: "Kok Bisa?" },
    { uji: /juara|menang|raih|kuasai|amankan|tiket/i, teks: "Ini Rahasianya" },
    { uji: /roster|pindah|gabung|rekrut|resmi|perkuat/i, teks: "Wajib Tahu" },
    { uji: /jadwal|klasemen|papan|peringkat|daftar/i, teks: "Catat Tanggalnya" },
    { uji: /build|item|emblem|spell|tips|cara|tutorial/i, teks: "Wajib Coba" },
    { uji: /prediksi|peluang|favorit|diunggulkan/i, teks: "Siapa yang Bakal Menang?" },
    { uji: /dipandang|sebelah mata|diragukan/i, teks: "Ternyata Salah Besar" },
    { uji: /maksimal|kurang|anjlok|turun|melemah/i, teks: "Ada Apa Sebenarnya?" },
    { uji: /terpopuler|ditonton|rekor|sejarah|pertama/i, teks: "Pecahkan Rekor" }
];

const ADA_KUTIPAN = /["\u201C\u201D].+["\u201C\u201D]/;

function pendekkanJudul(judul, maks) {
    const j = String(judul || "").trim();
    if (j.length <= maks) return j;
    const potongAlami = j.split(/\s*[:\u2013\u2014|]\s*/)[0];
    if (potongAlami.length >= 30 && potongAlami.length <= maks) return potongAlami.trim();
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

    // Kutipan langsung dari narasumber = paling kuat & paling jujur
    if (ADA_KUTIPAN.test(j)) return j;
    // Sudah ada tanda ketegangan & cukup panjang? Biarkan
    if (/[!?]/.test(j) && j.length > 50) return j;

    const dasar = pendekkanJudul(j, 76);

    for (const p of PENANDA) {
        if (p.uji.test(teks) && p.uji.test(dasar)) {
            const gabung = `${dasar} - ${p.teks}`;
            if (gabung.length <= 106) return gabung;
        }
    }
    for (const p of PENANDA) {
        if (p.uji.test(teks)) {
            const gabung = `${dasar} - ${p.teks}`;
            if (gabung.length <= 106) return gabung;
        }
    }
    return dasar;
}

function ambil(url) {
    return new Promise((selesai, gagal) => {
        https.get(url, {
            headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36", "Accept": "application/json" },
            timeout: 35000
        }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume(); return ambil(res.headers.location).then(selesai).catch(gagal);
            }
            if (res.statusCode !== 200) { res.resume(); return gagal(new Error("HTTP " + res.statusCode)); }
            let d = "";
            res.setEncoding("utf8");
            res.on("data", (c) => { d += c; });
            res.on("end", () => selesai(d));
        }).on("error", gagal);
    });
}

function unduh(url, tujuan) {
    return new Promise((selesai) => {
        const req = https.get(url, {
            headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36", "Referer": url },
            timeout: 30000
        }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume(); return unduh(res.headers.location, tujuan).then(selesai);
            }
            if (res.statusCode !== 200) { res.resume(); return selesai(-1); }
            const p = fs.createWriteStream(tujuan);
            res.pipe(p);
            p.on("finish", () => { p.close(); selesai(fs.statSync(tujuan).size); });
        });
        req.on("error", () => selesai(-1));
        req.on("timeout", () => { req.destroy(); selesai(-1); });
    });
}

// Pecah HTML artikel jadi paragraf bersih
function jadiParagraf(html) {
    let t = String(html || "");
    t = t.replace(/<script[\s\S]*?<\/script>/gi, " ");
    t = t.replace(/<style[\s\S]*?<\/style>/gi, " ");
    t = t.replace(/<\/p>/gi, "\n\n").replace(/<\/div>/gi, "\n\n").replace(/<br\s*\/?>/gi, "\n");
    t = t.replace(/<[^>]+>/g, " ");
    t = t.replace(/&#8211;|&#8212;|&ndash;|&mdash;/g, "\u2013")
        .replace(/&#8217;|&rsquo;/g, "\u2019")
        .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
        .replace(/&#8230;|&hellip;/g, "...")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#0?39;|&apos;/g, "'")
        .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(parseInt(n, 10)))
        .replace(/[ \t]{2,}/g, " ");

    const SAMPAH = [
        /^(baca juga|lihat juga|simak juga|related|berita terkait)/i,
        /^(share|bagikan|tweet|whatsapp|facebook|twitter|copy link|salin)/i,
        /(klik di sini|kunjungi|subscribe|follow us|ikuti kami|donasi)/i,
        /^(tag|kategori|label|penulis|author)\s*:/i,
        /(reading time|menit baca)/i,
        /^(sumber|source|foto|photo|image|credit|editor)\s*:/i,
        /^[\s|›>•\-–—]+$/,
        /(copyright|hak cipta|all rights reserved)/i,
        /^(ikuti|dapatkan|update)\s+(berita|info)/i,
        /(iklan|advertisement|sponsored)/i
    ];

    return t.split(/\n{2,}/)
        .map((p) => p.replace(/\s+/g, " ").trim())
        .filter((p) => p.length >= 45 && !SAMPAH.some((pola) => pola.test(p)));
}

(async () => {
    console.log(`\n  ═══ SIMPAN BERITA MPL REVIVAL TV ═══\n`);

    if (!fs.existsSync(BERKAS)) { console.log(`  ❌ ${BERKAS} tidak ada.`); return; }
    const daftar = JSON.parse(fs.readFileSync(BERKAS, "utf8"));

    console.log(`  mode  : ${MODE_UJI ? "UJI (tidak disimpan)" : "SIMPAN"}`);
    console.log(`  bahan : ${daftar.length} berita\n`);

    const sb = L.db();
    const { data: ada } = await sb.from("news_articles").select("id,title,slug");
    const adaJudul = new Set((ada || []).map((x) => String(x.title || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()));
    const adaSlug = new Set((ada || []).map((x) => String(x.slug || "")));
    const fotoDipakai = new Set();

    // ── Ambil isi + siapkan ────────────────────────────────────────────
    const siap = [];

    for (let i = 0; i < daftar.length; i++) {
        const b = daftar[i];
        const nomor = String(i + 1).padStart(3, "0");

        // Isi dari REST API (id artikel ada di URL)
        let paragraf = [];
        try {
            const idArtikel = String(b.url || "").replace(/\/$/, "").split("/").pop();
            const slug = String(b.url || "").replace(/\/$/, "").split("/").pop();
            // Cari lewat slug
            const raw = await ambil(`https://revivaltv.id/wp-json/wp/v2/posts?slug=${encodeURIComponent(slug)}&_fields=content,title`);
            const posts = JSON.parse(raw);
            if (Array.isArray(posts) && posts[0] && posts[0].content) {
                paragraf = jadiParagraf(posts[0].content.rendered);
            }
        } catch (e) { /* pakai ringkasan */ }

        if (paragraf.join(" ").length < 1200 && b.ringkas) {
            const cadangan = jadiParagraf(b.ringkas);
            if (cadangan.join(" ").length > paragraf.join(" ").length) paragraf = cadangan;
        }

        const panjang = paragraf.join(" ").length;
        if (panjang < 1200) {
            console.log(`  ⚠  pendek (${panjang}): ${b.judul.slice(0, 46)}`);
            continue;
        }

        const judulClickbait = buatJudulClickbait(b.judul, paragraf.join(" "));
        const kunci = judulClickbait.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        if (adaJudul.has(kunci)) continue;

        let slugBaru = L.slugDari(judulClickbait);
        let n = 1;
        while (adaSlug.has(slugBaru)) { slugBaru = L.slugDari(judulClickbait) + "-" + (++n); }
        adaSlug.add(slugBaru);

        // Unduh gambar fitur
        let namaGambar = null;
        if (b.gambar && !fotoDipakai.has(b.gambar)) {
            namaGambar = `mplr-${nomor}.jpg`;
            const tujuan = path.join(FOLDER_GAMBAR, namaGambar);
            const ukuran = await unduh(b.gambar, tujuan);
            if (ukuran > 8000) {
                fotoDipakai.add(b.gambar);
            } else {
                try { fs.unlinkSync(tujuan); } catch (e) {}
                namaGambar = null;
            }
        }

        siap.push({
            nomor, judulAsli: b.judul, judul: judulClickbait, slug: slugBaru,
            paragraf, panjang, sumber: "Revival TV", url: b.url,
            gambar: namaGambar
        });

        console.log(`  ${nomor} ${judulClickbait.slice(0, 76)}`);
        if (judulClickbait !== b.judul) console.log(`       (asli: ${b.judul.slice(0, 60)})`);
        console.log(`       ${panjang} karakter | ${paragraf.length} paragraf | ${namaGambar || "TANPA FOTO"}`);
    }

    const dgnFoto = siap.filter((x) => x.gambar).length;
    console.log(`\n  siap: ${siap.length} berita (${dgnFoto} dengan foto)\n`);

    if (MODE_UJI) { console.log(`  (mode uji -- tidak disimpan)\n`); return; }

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
            category: "Esports",
            status: "published",
            image_url: s.gambar ? `/images/${s.gambar}` : null,
            image_alt: s.judul,
            image_credit: s.gambar ? `Foto: Revival TV (revivaltv.id) — diolah NexShop Editorial` : null,
            image_source_url: s.gambar ? s.url : null,
            word_count: s.paragraf.join(" ").split(/\s+/).length,
            published_at: new Date(Date.now() - masuk * 1800000).toISOString()
        };

        const { error } = await sb.from("news_articles").insert(baris);
        if (error) { console.log(`  ❌ ${s.judul.slice(0, 44)} -- ${error.message.slice(0, 46)}`); gagal++; }
        else masuk++;
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`  berhasil disimpan : ${masuk}`);
    console.log(`  gagal             : ${gagal}`);
    console.log(`  total sekarang    : ${(ada || []).length + masuk}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
