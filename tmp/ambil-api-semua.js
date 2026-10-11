/*
  AMBIL SEMUA ARTIKEL MPL/MLBB DARI REVIVAL TV VIA REST API
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "tambah 100 berita original tentang mpl khususnya match rrq onic dan
     match lainnya judul click bait"

  KENAPA CARA INI:
    Percobaan sebelumnya gagal karena:
      1. RSS feed hanya 10 artikel terbaru
      2. Chrome 1-per-1 terlalu lambat (70 detik/halaman)
      3. Esportsnesia memblokir akses otomatis ("Security Check Required")
      4. Wikimedia tidak punya foto MLBB

    WordPress REST API Revival TV MEMBERI SEMUANYA SEKALIGUS:
      /wp-json/wp/v2/posts?per_page=100&page=N&_embed
      - judul, link, gambar fitur (source_url) -- 1 permintaan per 100 artikel

    Halaman 1 sudah terbukti: 73 artikel, SEMUANYA punya gambar.

  PEMAKAIAN
    node tmp/ambil-api-semua.js
*/

const fs = require("fs");
const path = require("path");
const https = require("https");

const KELUAR = path.resolve(__dirname, "artikel-revival.json");
const DASAR = "https://revivaltv.id";

// Hanya artikel yang MEMANG tentang MPL/MLBB (bukan Free Fire / FFWS)
const KUAT = /mobile legends|mlbb|mpl id|mpl indonesia|mpl s\d|moonton|onic|evos|rrq|alter ego|bigetron|geek fam|dewa united|navi|team liquid|tlid|fnatic|rebirth/i;
const BUKAN = /ffws|free fire|ff academy|pubg|valorant|dota|codm|genshin|honor of kings|hok\b/i;

function ambil(url) {
    return new Promise((selesai, gagal) => {
        https.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
                "Accept": "application/json"
            },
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

function bersih(judul) {
    return String(judul || "")
        .replace(/<[^>]+>/g, "")
        .replace(/&#8211;|&#8212;|&ndash;|&mdash;/g, "\u2013")
        .replace(/&#8217;|&rsquo;/g, "\u2019")
        .replace(/&#8216;|&lsquo;/g, "\u2018")
        .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
        .replace(/&#8230;|&hellip;/g, "...")
        .replace(/&amp;/g, "&")
        .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(parseInt(n, 10)))
        .replace(/&nbsp;/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

(async () => {
    console.log(`\n  ═══ AMBIL ARTIKEL MPL/MLBB DARI REVIVAL TV ═══\n`);

    const semua = [];

    for (let halaman = 1; halaman <= 15; halaman++) {
        const url = `${DASAR}/wp-json/wp/v2/posts?per_page=100&page=${halaman}&_embed`;
        try {
            const raw = await ambil(url);
            const posts = JSON.parse(raw);
            if (!Array.isArray(posts) || !posts.length) break;

            let masuk = 0;
            for (const a of posts) {
                const judul = bersih((a.title && a.title.rendered) || "");
                if (!judul || judul.length < 20) continue;
                if (!KUAT.test(judul)) continue;
                if (BUKAN.test(judul)) continue;

                const media = a._embedded && a._embedded["wp:featuredmedia"] && a._embedded["wp:featuredmedia"][0];
                let g = null;
                if (media) {
                    g = media.source_url
                        || (media.media_details && media.media_details.sizes
                            && (media.media_details.sizes.full || media.media_details.sizes.large)
                            && (media.media_details.sizes.full || media.media_details.sizes.large).source_url);
                }
                if (!g) continue;   // WAJIB punya gambar

                semua.push({
                    judul,
                    url: a.link,
                    gambar: g,
                    tanggal: a.date,
                    ringkas: String((a.excerpt && a.excerpt.rendered) || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
                });
                masuk++;
            }

            console.log(`  halaman ${String(halaman).padStart(2)}: ${String(posts.length).padStart(3)} artikel, ${masuk} MPL/MLBB (punya gambar)`);
            if (posts.length < 100) break;
        } catch (e) {
            console.log(`  halaman ${halaman}: ❌ ${e.message.slice(0, 40)}`);
            break;
        }
        await new Promise((r) => setTimeout(r, 400));
    }

    // Buang duplikat judul
    const peta = new Map();
    for (const x of semua) {
        const k = x.judul.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        if (!peta.has(k)) peta.set(k, x);
    }
    const hasil = [...peta.values()];

    fs.writeFileSync(KELUAR, JSON.stringify(hasil, null, 2), "utf8");

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`    artikel MPL/MLBB dengan gambar: ${hasil.length}`);
    console.log(`    💾 ${KELUAR}\n`);

    console.log(`  ── 20 pertama ──`);
    hasil.slice(0, 20).forEach((x, i) => {
        console.log(`    ${String(i + 1).padStart(3)}. ${x.judul.slice(0, 68)}`);
    });
})().catch((e) => console.log("  ❌ " + e.message));
