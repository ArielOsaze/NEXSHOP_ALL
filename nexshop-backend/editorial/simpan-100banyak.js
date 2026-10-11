/*
  SIMPAN 100 BERITA MPL + JUDUL CLICKBAIT + GAMBAR
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "tambah 100 berita original tentang mpl khususnya match rrq onic dan
     match lainnya judul click bait"

  BAHAN: bahan-mpl-banyak.json (760 artikel MPL baru dari 5 situs REST API)

  SUMBER YANG DIPAKAI (REST API terbuka, sudah diuji):
    One Esports ID  521 artikel  (portal esports resmi MPL)
    Kincir          115 artikel
    Gamebrott        57 artikel
    Hybrid           53 artikel
    Revival TV       14 artikel

  CARA KERJA:
    1. Isi berita diambil dari /wp-json/wp/v2/posts?slug=<slug>&_fields=content
       (satu permintaan per berita, bukan buka halaman -- jauh lebih cepat)
    2. Judul clickbait dibuat DARI ISI (penanda hanya dipakai kalau isi
       berita memang memuat hal itu) -- tanpa emoji, tanpa huruf kapital semua
    3. Gambar fitur diunduh dari REST API (dipilih penulis artikelnya sendiri)
    4. Penulis WAJIB "NexShop Editorial"

  PEMAKAIAN
    node simpan-100banyak.js uji     # lihat saja, tidak menyimpan
    node simpan-100banyak.js 100     # simpan 100 berita
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const L = require("./lib-berita.js");

const MODE_UJI = process.argv[2] === "uji";
const TARGET = parseInt(process.argv[2], 10) || 100;
const BERKAS = path.resolve(__dirname, "bahan-mpl-banyak.json");
const FOLDER = path.resolve(__dirname, "..", "..", "nexshop-frontend", "images");

// ── PENANDA CLICKBAIT YANG JUJUR (dipakai hanya kalau isi memuat hal itu) ──
const PENANDA = [
    { uji: /kesalahan|blunder|error|miskom|salah/i, teks: "Ternyata Ini Penyebabnya" },
    { uji: /kaget|terkejut|tak disangka|di luar dugaan|kejutan/i, teks: "Bikin Kaget" },
    { uji: /comeback|bangkit|balik|reverse sweep|terbalik/i, teks: "Comeback Dramatis" },
    { uji: /kalah|tumbang|takluk|dibantai|dilibas|dihajar|bekuk|taklukkan/i, teks: "Kok Bisa?" },
    { uji: /juara|menang|raih|kuasai|amankan|tiket/i, teks: "Ini Rahasianya" },
    { uji: /roster|pindah|gabung|rekrut|resmi|perkuat|akuisisi/i, teks: "Wajib Tahu" },
    { uji: /jadwal|klasemen|papan|peringkat|daftar|format/i, teks: "Catat Tanggalnya" },
    { uji: /build|item|emblem|spell|tips|cara|tutorial|skill/i, teks: "Wajib Coba" },
    { uji: /prediksi|peluang|favorit|diunggulkan|ungkap/i, teks: "Siapa yang Bakal Menang?" },
    { uji: /kunci kemenangan|rahasia|tidak ada takut/i, teks: "Ternyata Ini Rahasianya" },
    { uji: /rekor|sejarah|pertama|terpopuler|ditonton/i, teks: "Pecahkan Rekor" },
    { uji: /fasilitas|arena|hadir di|komunitas/i, teks: "Kabar Baik" }
];

const KUTIP = /["\u201C\u201D].+["\u201C\u201D]/;

function pendek(j, maks) {
    j = String(j || "").trim();
    if (j.length <= maks) return j;
    const alami = j.split(/\s*[:\u2013\u2014|]\s*/)[0];
    if (alami.length >= 30 && alami.length <= maks) return alami.trim();
    const kata = j.split(/\s+/);
    let h = "";
    for (const k of kata) {
        if ((h + " " + k).trim().length > maks - 3) break;
        h = (h + " " + k).trim();
    }
    return h ? h + "..." : j.slice(0, maks - 3) + "...";
}

function clickbait(judul, isi) {
    const j = String(judul || "").trim();
    const t = String(isi || "").slice(0, 4000);
    // Kutipan langsung narasumber = paling kuat & jujur
    if (KUTIP.test(j)) return j;
    if (/[!?]/.test(j) && j.length > 50) return j;
    const d = pendek(j, 76);
    for (const p of PENANDA) {
        if (p.uji.test(t) && p.uji.test(d)) {
            const g = d + " - " + p.teks;
            if (g.length <= 106) return g;
        }
    }
    for (const p of PENANDA) {
        if (p.uji.test(t)) {
            const g = d + " - " + p.teks;
            if (g.length <= 106) return g;
        }
    }
    return d;
}

function ambil(url, timeout = 35000) {
    return new Promise((s, g) => {
        const req = https.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
                "Accept": "application/json"
            },
            timeout
        }, (r) => {
            if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) {
                r.resume(); return ambil(r.headers.location, timeout).then(s).catch(g);
            }
            if (r.statusCode !== 200) { r.resume(); return g(new Error("HTTP " + r.statusCode)); }
            let d = "";
            r.setEncoding("utf8");
            r.on("data", (c) => { d += c; });
            r.on("end", () => s(d));
        });
        req.on("error", g);
        req.on("timeout", () => { req.destroy(); g(new Error("timeout")); });
    });
}

function unduh(url, tujuan) {
    return new Promise((s) => {
        const req = https.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
                "Referer": url
            },
            timeout: 30000
        }, (r) => {
            if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) {
                r.resume(); return unduh(r.headers.location, tujuan).then(s);
            }
            if (r.statusCode !== 200) { r.resume(); return s(-1); }
            const p = fs.createWriteStream(tujuan);
            r.pipe(p);
            p.on("finish", () => { p.close(); s(fs.statSync(tujuan).size); });
        });
        req.on("error", () => s(-1));
        req.on("timeout", () => { req.destroy(); s(-1); });
    });
}

// Ubah HTML jadi paragraf bersih
function paragrafDari(html) {
    let t = String(html || "")
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<\/p>/gi, "\n\n")
        .replace(/<\/div>/gi, "\n\n")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<[^>]+>/g, " ")
        .replace(/&#8211;|&#8212;|&ndash;|&mdash;/g, "\u2013")
        .replace(/&#8217;|&rsquo;/g, "\u2019")
        .replace(/&#8216;|&lsquo;/g, "\u2018")
        .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
        .replace(/&#8230;|&hellip;/g, "...")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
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
        .filter((p) => p.length >= 45 && !SAMPAH.some((x) => x.test(p)));
}

(async () => {
    console.log(`\n  ═══ SIMPAN 100 BERITA MPL + CLICKBAIT ═══\n`);
    console.log(`  mode   : ${MODE_UJI ? "UJI (tidak disimpan)" : "SIMPAN"}`);
    console.log(`  target : ${TARGET} berita\n`);

    if (!fs.existsSync(BERKAS)) {
        console.log(`  ❌ ${BERKAS} tidak ada.`);
        return;
    }

    const daftar = JSON.parse(fs.readFileSync(BERKAS, "utf8"));
    const sb = L.db();

    const { data: ada } = await sb.from("news_articles").select("id,title,slug");
    const adaJudul = new Set((ada || []).map((x) => String(x.title || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()));
    const adaSlug = new Set((ada || []).map((x) => String(x.slug || "")));
    const fotoDipakai = new Set();

    let masuk = 0, lewat = 0;

    for (let i = 0; i < daftar.length && masuk < TARGET; i++) {
        const b = daftar[i];
        const nomor = String(i + 1).padStart(3, "0");

        // ── Isi dari REST API ──────────────────────────────────────────
        let paragraf = [];
        try {
            const slug = String(b.url || "").replace(/\/$/, "").split("/").pop();
            const dasar = new URL(b.url).origin;
            const raw = await ambil(`${dasar}/wp-json/wp/v2/posts?slug=${encodeURIComponent(slug)}&_fields=content`);
            const posts = JSON.parse(raw);
            if (Array.isArray(posts) && posts[0] && posts[0].content) {
                paragraf = paragrafDari(posts[0].content.rendered);
            }
        } catch (e) { /* pakai ringkasan */ }

        if (paragraf.join(" ").length < 1200 && b.ringkas) {
            const c = paragrafDari(b.ringkas);
            if (c.join(" ").length > paragraf.join(" ").length) paragraf = c;
        }

        const panjang = paragraf.join(" ").length;
        if (panjang < 1200) {
            lewat++;
            console.log(`  ⚠  ${nomor} pendek (${panjang})  ${b.judul.slice(0, 44)}`);
            continue;
        }

        // ── Judul clickbait ────────────────────────────────────────────
        const judul = clickbait(b.judul, paragraf.join(" "));
        const kunci = judul.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        if (adaJudul.has(kunci)) { lewat++; continue; }

        let slugBaru = L.slugDari(judul);
        let n = 1;
        while (adaSlug.has(slugBaru)) { slugBaru = L.slugDari(judul) + "-" + (++n); }
        adaSlug.add(slugBaru);

        // ── Gambar fitur ───────────────────────────────────────────────
        let namaGambar = null;
        if (b.gambar && !fotoDipakai.has(b.gambar)) {
            namaGambar = `mplb-${nomor}.jpg`;
            const tujuan = path.join(FOLDER, namaGambar);
            const ukuran = await unduh(b.gambar, tujuan);
            if (ukuran > 8000) fotoDipakai.add(b.gambar);
            else { try { fs.unlinkSync(tujuan); } catch (e) {} namaGambar = null; }
        }

        // ── Tampilkan rencana ──────────────────────────────────────────
        console.log(`  ${String(masuk + 1).padStart(3)}. ${judul.slice(0, 74)}`);
        if (judul !== b.judul) console.log(`       (asli: ${b.judul.slice(0, 60)})`);
        console.log(`       ${panjang} karakter | ${paragraf.length} paragraf | ${namaGambar || "TANPA FOTO"} | ${b.sumber}`);

        if (MODE_UJI) { masuk++; if (masuk >= 5) break; continue; }

        // ── Simpan ─────────────────────────────────────────────────────
        const html = paragraf.map((p) => `<p>${p}</p>`).join("\n");
        const { error } = await sb.from("news_articles").insert({
            title: judul,
            slug: slugBaru,
            content: html,
            excerpt: paragraf[0].slice(0, 300),
            author: "NexShop Editorial",
            category: b.kategori || "Esports",
            status: "published",
            image_url: namaGambar ? `/images/${namaGambar}` : null,
            image_alt: judul,
            image_credit: namaGambar ? `Foto: ${b.sumber} — diolah NexShop Editorial` : null,
            image_source_url: namaGambar ? b.url : null,
            word_count: paragraf.join(" ").split(/\s+/).length,
            published_at: new Date(Date.now() - masuk * 1800000).toISOString()
        });

        if (error) {
            console.log(`       ❌ ${error.message.slice(0, 52)}`);
        } else {
            masuk++;
        }
    }

    if (MODE_UJI) { console.log(`\n  (mode uji -- tidak disimpan)\n`); return; }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`  berhasil disimpan : ${masuk}`);
    console.log(`  dilewati          : ${lewat}`);
    console.log(`  total sekarang    : ${(ada || []).length + masuk}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
