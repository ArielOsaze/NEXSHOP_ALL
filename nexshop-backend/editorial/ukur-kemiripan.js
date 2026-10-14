/*
  UKUR KEMIRIPAN ISI BERITA DENGAN SUMBERNYA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "smua konten hanya original foto hanya penmdukung tuagsmu hanyalah
     scraping dan buat dri ulang dr awal berita yg original pembuatnya
     wajib nexshop editorial"

  KENAPA ALAT INI ADA
    Penanda kata (audit-keaslian.js) hanya menangkap kalimat pembuka khas
    sumber. Penyalinan yang lebih halus -- paragraf demi paragraf -- tidak
    tertangkap. Alat ini mengukur yang sebenarnya: berapa persen rangkaian
    8 kata berturut-turut milik berita kita yang SAMA PERSIS dengan
    rangkaian 8 kata di artikel sumbernya.

    Ukuran ini standar untuk memeriksa duplikasi. Ambang yang dipakai:
      < 8%   : tulisan sendiri (aman)
      8-20%  : terlalu mirip, perlu ditulis ulang
      > 20%  : salinan

  CARA KERJA
    1. Ambil berita yang punya image_source_url (tautan artikel sumber)
    2. Unduh artikel sumbernya (REST API WordPress / halaman biasa)
    3. Buang tag HTML, tanda baca, samakan huruf kecil
    4. Hitung n-gram 8 kata yang sama di kedua teks
    5. Laporkan persentase + contoh kalimat yang sama

  PEMAKAIAN (di server)
    node editorial/ukur-kemiripan.js 40      # periksa 40 berita
    node editorial/ukur-kemiripan.js 40 --simpan   # + tulis hasil ke berkas
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const sb = require("../config/db");

const BATAS = parseInt(process.argv[2], 10) || 30;
const SIMPAN = process.argv.includes("--simpan");

function ambil(url, timeout = 25000) {
    return new Promise((s, g) => {
        const req = https.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
                Accept: "text/html,application/json"
            },
            timeout
        }, (r) => {
            if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) {
                r.resume();
                const next = r.headers.location.startsWith("http") ? r.headers.location : new URL(r.headers.location, url).href;
                return ambil(next, timeout).then(s).catch(g);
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

function teksBersih(html) {
    return String(html || "")
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&#8217;|&rsquo;|&#8216;|&lsquo;/g, "'")
        .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
        .replace(/&nbsp;|&amp;|&lt;|&gt;|&quot;|&#0?39;/g, " ")
        .replace(/&#(\d+);/g, " ")
        .replace(/[^a-zA-Z0-9\u00C0-\u024F\s]/g, " ")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
}

function ngram(kata, n) {
    const set = new Set();
    for (let i = 0; i + n <= kata.length; i += 1) {
        set.add(kata.slice(i, i + n).join(" "));
    }
    return set;
}

/* Ambil isi artikel sumber. WordPress: coba REST API dulu (paling bersih),
   kalau gagal baru halaman HTML-nya. */
async function isiSumber(url) {
    try {
        const u = new URL(url);
        const potongan = u.pathname.split("/").filter(Boolean);
        const slug = potongan[potongan.length - 1] || "";
        if (slug) {
            const api = `${u.origin}/wp-json/wp/v2/posts?slug=${encodeURIComponent(slug)}&_fields=content`;
            try {
                const j = JSON.parse(await ambil(api));
                if (Array.isArray(j) && j[0] && j[0].content && j[0].content.rendered) {
                    return teksBersih(j[0].content.rendered);
                }
            } catch (_) { /* lanjut ke halaman biasa */ }
        }
    } catch (_) {}
    const html = await ambil(url);
    // Ambil bagian artikel saja supaya menu/footer tidak ikut terhitung
    const isi = html.match(/<article[\s\S]*?<\/article>/i) || html.match(/<main[\s\S]*?<\/main>/i) || [html];
    return teksBersih(isi[0]);
}

(async () => {
    const { data } = await sb
        .from("news_articles")
        .select("id,title,content,image_source_url,word_count")
        .not("image_source_url", "is", null)
        .order("id", { ascending: true })
        .limit(BATAS);

    console.log(`\n  ═══ UKUR KEMIRIPAN DENGAN SUMBER (${(data || []).length} berita) ═══\n`);

    const hasil = [];
    let gagal = 0;

    for (const a of data || []) {
        let persen = null;
        try {
            const sumberTeks = await isiSumber(a.image_source_url);
            const kita = teksBersih(a.content);
            const kKita = kita.split(" ").filter(Boolean);
            const kSumber = sumberTeks.split(" ").filter(Boolean);
            if (kSumber.length < 60) { gagal += 1; continue; }

            const nKita = ngram(kKita, 8);
            const nSumber = ngram(kSumber, 8);
            if (!nKita.size) { gagal += 1; continue; }

            let sama = 0;
            for (const g of nKita) if (nSumber.has(g)) sama += 1;
            persen = (sama / nKita.size) * 100;

            // contoh kalimat yang sama persis
            const contoh = [];
            for (const g of nKita) {
                if (nSumber.has(g)) { contoh.push(g); if (contoh.length >= 2) break; }
            }

            hasil.push({ id: a.id, judul: a.title, persen: Number(persen.toFixed(1)), sumber: a.image_source_url, contoh });
            const tanda = persen < 8 ? "aman" : (persen < 20 ? "perlu ditulis ulang" : "SALINAN");
            console.log(`    [${String(a.id).padStart(4)}] ${String(persen.toFixed(1)).padStart(5)}%  ${tanda.padEnd(20)} ${a.title.slice(0, 46)}`);
        } catch (e) {
            gagal += 1;
        }
        await new Promise((r) => setTimeout(r, 220));
    }

    const rata = hasil.length ? hasil.reduce((s, x) => s + x.persen, 0) / hasil.length : 0;
    const salinan = hasil.filter((x) => x.persen >= 20).length;
    const perlu = hasil.filter((x) => x.persen >= 8 && x.persen < 20).length;
    const aman = hasil.filter((x) => x.persen < 8).length;

    console.log(`\n  ═══ RINGKASAN ═══`);
    console.log(`    diperiksa            : ${hasil.length}`);
    console.log(`    rata-rata kemiripan  : ${rata.toFixed(1)}%`);
    console.log(`    aman (<8%)           : ${aman}`);
    console.log(`    perlu ditulis ulang  : ${perlu}`);
    console.log(`    salinan (>=20%)      : ${salinan}`);
    console.log(`    gagal diukur         : ${gagal}\n`);

    if (hasil.some((x) => x.contoh.length)) {
        console.log("  contoh rangkaian kata yang SAMA PERSIS dengan sumber:");
        hasil.filter((x) => x.contoh.length).slice(0, 4).forEach((x) => {
            console.log(`    [${x.id}] "${x.contoh[0].slice(0, 80)}"`);
        });
        console.log("");
    }

    if (SIMPAN) {
        const f = path.resolve(__dirname, "hasil-kemiripan.json");
        fs.writeFileSync(f, JSON.stringify({ dibuat: new Date().toISOString(), ringkasan: { diperiksa: hasil.length, rata: Number(rata.toFixed(1)), aman, perlu, salinan }, hasil }, null, 2));
        console.log(`  📄 ${f}\n`);
    }
})().catch((e) => console.log("  ❌ " + e.message));
