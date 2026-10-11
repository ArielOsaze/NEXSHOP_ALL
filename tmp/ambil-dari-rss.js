/*
  AMBIL GAMBAR DARI RSS FEED (JAUH LEBIH CEPAT)
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "tambah 100 berita original tentang mpl khususnya match rrq onic dan
     match lainnya judul click bait"

  MASALAH CARA LAMA:
    Membuka 86 halaman satu per satu dengan Chrome = ~70 detik per halaman
    (Esportsnesia memakai networkidle2 yang tidak pernah tercapai).
    Total > 1,5 jam dan banyak yang tetap gagal.

  CARA BARU (jauh lebih cepat & andal):
    Feed WordPress SUDAH memuat gambar fitur di dalam <item>-nya:
      - <media:content url="...">   (paling umum)
      - <media:thumbnail url="...">
      - <enclosure url="..." type="image/...">
      - <img src="..."> di dalam <content:encoded> / <description>
    Jadi TIDAK PERLU buka halamannya sama sekali. Satu permintaan HTTP
    per feed (bukan per berita) = ~30x lebih cepat.

  PEMAKAIAN
    node tmp/ambil-dari-rss.js
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

const BAHAN = path.resolve(__dirname, "..", "nexshop-backend", "editorial", "bahan-100.json");
const KELUAR = path.resolve(__dirname, "..", "nexshop-frontend", "images");
const HASIL = path.resolve(__dirname, "hasil-100.json");

// Feed yang sama seperti saat mengumpulkan berita
const FEED = [
    "https://revivaltv.id/tag/mpl-id/feed/",
    "https://revivaltv.id/tag/mpl-id/feed/?paged=2",
    "https://revivaltv.id/tag/mpl-id/feed/?paged=3",
    "https://revivaltv.id/tag/mpl-id/feed/?paged=4",
    "https://revivaltv.id/tag/mpl-id/feed/?paged=5",
    "https://revivaltv.id/tag/mlbb/feed/",
    "https://revivaltv.id/tag/mlbb/feed/?paged=2",
    "https://revivaltv.id/tag/mlbb/feed/?paged=3",
    "https://revivaltv.id/tag/onic/feed/",
    "https://revivaltv.id/tag/evos/feed/",
    "https://esportsnesia.com/tag/mpl/feed/",
    "https://esportsnesia.com/tag/mpl/feed/?paged=2",
    "https://esportsnesia.com/tag/rrq/feed/",
    "https://esportsnesia.com/tag/onic/feed/",
    "https://esportsnesia.com/tag/evos/feed/",
    "https://esportsnesia.com/tag/mobile-legends/feed/?paged=2",
    "https://esportsnesia.com/tag/mobile-legends/feed/?paged=3",
    "https://esportsnesia.com/tag/mobile-legends/feed/?paged=4",
    "https://esportsnesia.com/tag/mobile-legends/feed/?paged=5",
    "https://esportsnesia.com/tag/mobile-legends/feed/?paged=6",
    "https://esportsnesia.com/tag/mobile-legends/feed/?paged=7",
    "https://esportsnesia.com/tag/mobile-legends/feed/?paged=8",
    "https://esportsnesia.com/tag/mobile-legends/feed/?paged=9",
    "https://esportsnesia.com/tag/mobile-legends/feed/?paged=10",
    "https://esportsnesia.com/tag/mobile-legends/feed/?paged=11",
    "https://esportsnesia.com/tag/mobile-legends/feed/?paged=12"
];

function ambil(url) {
    return new Promise((selesai, gagal) => {
        const mod = url.startsWith("https") ? https : http;
        const req = mod.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                "Accept": "application/rss+xml, application/xml, text/xml, */*"
            },
            timeout: 30000
        }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume(); return ambil(res.headers.location).then(selesai).catch(gagal);
            }
            if (res.statusCode !== 200) { res.resume(); return gagal(new Error("HTTP " + res.statusCode)); }
            let d = "";
            res.setEncoding("utf8");
            res.on("data", (c) => { d += c; });
            res.on("end", () => selesai(d));
        });
        req.on("error", gagal);
        req.on("timeout", () => { req.destroy(); gagal(new Error("timeout")); });
    });
}

function unduh(url, tujuan) {
    return new Promise((selesai) => {
        const mod = url.startsWith("https") ? https : http;
        const req = mod.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
                "Referer": url
            },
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

// Normalkan judul supaya bisa dicocokkan dengan bahan-100.json
function kunciJudul(judul) {
    return String(judul || "")
        .replace(/&#8211;|&#8212;|&ndash;|&mdash;/g, "-")
        .replace(/&#8217;|&rsquo;/g, "'")
        .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
        .replace(/&amp;/g, "&")
        .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(parseInt(n, 10)))
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase()
        .replace(/[\u2010-\u2015\u2212]/g, "-")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}

// Ambil URL gambar fitur dari satu blok <item>
function gambarDariItem(blok) {
    // 1. media:content
    let m = blok.match(/<media:content[^>]*url=["']([^"']+)["']/i);
    if (m && /\.(jpg|jpeg|png|webp)/i.test(m[1])) return m[1];

    // 2. media:thumbnail
    m = blok.match(/<media:thumbnail[^>]*url=["']([^"']+)["']/i);
    if (m && /\.(jpg|jpeg|png|webp)/i.test(m[1])) return m[1];

    // 3. enclosure gambar
    m = blok.match(/<enclosure[^>]*url=["']([^"']+)["'][^>]*type=["']image[^"']*["']/i);
    if (m) return m[1];
    m = blok.match(/<enclosure[^>]*type=["']image[^"']*["'][^>]*url=["']([^"']+)["']/i);
    if (m) return m[1];

    // 4. <img src> di dalam content:encoded / description
    m = blok.match(/<img[^>]+src=["']([^"']+\.(?:jpg|jpeg|png|webp)[^"']*)["']/i);
    if (m) return m[1];

    return null;
}

(async () => {
    const bahan = JSON.parse(fs.readFileSync(BAHAN, "utf8"));
    let hasil = [];
    if (fs.existsSync(HASIL)) {
        try { hasil = JSON.parse(fs.readFileSync(HASIL, "utf8")); } catch (e) { hasil = []; }
    }
    const sudahOk = new Set(hasil.filter((x) => x.status === "ok").map((x) => x.judul));

    console.log(`\n  ═══ AMBIL GAMBAR DARI RSS (${bahan.length} berita) ═══\n`);
    console.log(`  sudah punya gambar: ${sudahOk.size}\n`);

    // ── Kumpulkan peta judul -> url gambar dari SEMUA feed ─────────────
    const peta = new Map();
    let feedOk = 0;

    for (const url of FEED) {
        try {
            const xml = await ambil(url);
            const items = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
            let dapat = 0;

            for (const blok of items) {
                const mt = blok.match(/<title>([\s\S]*?)<\/title>/i);
                if (!mt) continue;
                let judul = mt[1].replace(/<!\[CDATA\[|\]\]>/g, "").trim();
                judul = judul.replace(/&#8211;|&#8212;|&ndash;/g, "-")
                    .replace(/&#8217;|&rsquo;/g, "'")
                    .replace(/&#8220;|&#8221;/g, '"')
                    .replace(/&amp;/g, "&")
                    .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(parseInt(n, 10)))
                    .replace(/\s+/g, " ").trim();

                const g = gambarDariItem(blok);
                if (g) {
                    peta.set(kunciJudul(judul), g);
                    dapat++;
                }
            }

            feedOk++;
            console.log(`  ✅ ${String(url).replace(/^https?:\/\/[^/]+/, "").padEnd(46)} gambar:${dapat}`);
        } catch (e) {
            console.log(`  ❌ ${String(url).replace(/^https?:\/\/[^/]+/, "").padEnd(46)} ${e.message.slice(0, 30)}`);
        }
        await new Promise((r) => setTimeout(r, 400));
    }

    console.log(`\n  feed berhasil: ${feedOk}/${FEED.length}`);
    console.log(`  judul dengan gambar: ${peta.size}\n`);

    // ── Unduh gambar untuk berita yang cocok ──────────────────────────
    let ok = 0, gagal = 0;

    for (let i = 0; i < bahan.length; i++) {
        const b = bahan[i];
        const nomor = String(i + 1).padStart(3, "0");

        if (sudahOk.has(b.judul)) continue;

        const urlGambar = peta.get(kunciJudul(b.judul));

        if (!urlGambar) {
            gagal++;
            hasil.push({ judul: b.judul, status: "tanpa-gambar", sumber: b.sumber, sumberUrl: b.url });
            continue;
        }

        const namaBaru = `mplx-${nomor}.jpg`;
        const tujuan = path.join(KELUAR, namaBaru);
        const ukuran = await unduh(urlGambar, tujuan);

        if (ukuran > 8000) {
            ok++;
            console.log(`  ${nomor} ✅ ${namaBaru} (${ukuran})  ${b.judul.slice(0, 42)}`);
            hasil.push({ judul: b.judul, status: "ok", gambarBaru: namaBaru, urlGambar, sumber: b.sumber, sumberUrl: b.url });
        } else {
            try { fs.unlinkSync(tujuan); } catch (e) {}
            gagal++;
            console.log(`  ${nomor} ❌ kecil (${ukuran})  ${b.judul.slice(0, 42)}`);
            hasil.push({ judul: b.judul, status: "gagal-unduh", sumber: b.sumber, sumberUrl: b.url });
        }

        if ((ok + gagal) % 15 === 0) fs.writeFileSync(HASIL, JSON.stringify(hasil, null, 2), "utf8");
    }

    fs.writeFileSync(HASIL, JSON.stringify(hasil, null, 2), "utf8");

    const totalOk = hasil.filter((x) => x.status === "ok").length;
    console.log(`\n  putaran ini: berhasil ${ok} | gagal ${gagal}`);
    console.log(`  TOTAL gambar siap: ${totalOk} dari ${bahan.length}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
