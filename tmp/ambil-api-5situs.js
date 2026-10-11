/*
  AMBIL SEMUA ARTIKEL MPL/MLBB DARI 5 SITUS REST API YANG TERBUKA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "tambah 100 berita original tentang mpl khususnya match rrq onic dan
     match lainnya judul click bait"

  SITUS YANG REST API-NYA TERBUKA (sudah diuji):
    One Esports ID  https://www.oneesports.id   (portal esports resmi MPL)
    Revival TV      https://revivaltv.id
    Kincir          https://kincir.com
    Hybrid          https://hybrid.co.id
    Gamebrott       https://gamebrott.com

  SATU PERMINTAAN = 100 ARTIKEL + GAMBAR FITUR SEKALIGUS.
  Hanya artikel yang MEMANG MPL/MLBB yang diambil (bukan Free Fire, PUBG,
  Valorant, dll). Artikel WAJIB punya gambar fitur -- kalau tidak, dilewati
  (lebih baik tanpa berita daripada berita tanpa foto).

  PEMAKAIAN
    node tmp/ambil-api-5situs.js
*/

const fs = require("fs");
const path = require("path");
const https = require("https");

const KELUAR = path.resolve(__dirname, "artikel-5situs.json");

const SITUS = [
    { nama: "One Esports ID", dasar: "https://www.oneesports.id", kategori: "Esports" },
    { nama: "Revival TV", dasar: "https://revivaltv.id", kategori: "Esports" },
    { nama: "Kincir", dasar: "https://kincir.com", kategori: "Gaming" },
    { nama: "Hybrid", dasar: "https://hybrid.co.id", kategori: "Gaming" },
    { nama: "Gamebrott", dasar: "https://gamebrott.com", kategori: "Gaming" }
];

// WAJIB memuat penanda MPL/MLBB di JUDUL
const KUAT = /mobile legends|mlbb|mpl id|mpl indonesia|mpl s\d|mpl my|moonton|onic|evos|rrq|alter ego|bigetron|geek fam|dewa united|navi|team liquid|tlid|fnatic|rebirth|kairi|sanz|ferxiic|alberttt|faviannn|hazle|kiboy|skylar|baloyskie|aran|drichel|kennzyy/i;

// JANGAN ambil game lain
const BUKAN = /ffws|free fire|ff academy|pubg|valorant|dota|codm|genshin|honkai|honor of kings|\bhok\b|wild rift|league of legends|\blol\b|csgo|counter.?strike|apex legends|fortnite|overwatch|roblox|minecraft|fifa|efootball/i;

function ambil(url, timeout = 35000) {
    return new Promise((selesai, gagal) => {
        const req = https.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
                "Accept": "application/json"
            },
            timeout
        }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume(); return ambil(res.headers.location, timeout).then(selesai).catch(gagal);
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
    console.log(`\n  ═══ AMBIL ARTIKEL MPL/MLBB DARI 5 SITUS ═══\n`);

    const semua = [];

    for (const s of SITUS) {
        let totalSitus = 0;

        for (let halaman = 1; halaman <= 12; halaman++) {
            const url = `${s.dasar}/wp-json/wp/v2/posts?per_page=100&page=${halaman}&_embed`;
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
                    if (!g) continue;

                    semua.push({
                        judul,
                        url: a.link,
                        gambar: g,
                        tanggal: a.date,
                        sumber: s.nama,
                        kategori: s.kategori,
                        ringkas: String((a.excerpt && a.excerpt.rendered) || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
                    });
                    masuk++;
                    totalSitus++;
                }

                if (posts.length < 100) break;
            } catch (e) {
                break;
            }
            await new Promise((r) => setTimeout(r, 300));
        }

        console.log(`  ${s.nama.padEnd(16)} artikel MPL/MLBB: ${totalSitus}`);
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
    console.log(`    total artikel MPL/MLBB (punya gambar): ${hasil.length}`);
    console.log(`    💾 ${KELUAR}\n`);

    console.log(`  ── 25 pertama ──`);
    hasil.slice(0, 25).forEach((x, i) => {
        console.log(`    ${String(i + 1).padStart(3)}. [${x.sumber.slice(0, 10).padEnd(10)}] ${x.judul.slice(0, 58)}`);
    });
})().catch((e) => console.log("  ❌ " + e.message));
