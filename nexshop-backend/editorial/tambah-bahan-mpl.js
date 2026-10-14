/*
  TAMBAH BAHAN MPL / MOBILE LEGENDS
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "tambah 100 berita lagi ... banyakin mpl id"

  KENAPA SKRIP INI ADA
    Pengambilan pertama (cari-bahan-baru.js) menghasilkan 175 bahan, tetapi
    hanya 29 yang benar-benar tentang MPL/MLBB. Pemilik toko minta MPL
    diperbanyak, jadi skrip ini menyisir KHUSUS kanal Mobile Legends dari
    beberapa sumber sekaligus, beberapa halaman ke belakang, lalu
    MENGGABUNGKAN hasilnya ke bahan-baru.json (tanpa menimpa yang sudah ada).

  PEMAKAIAN (di server)
    node editorial/tambah-bahan-mpl.js
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const sb = require("../config/db");

const BERKAS = path.resolve(__dirname, "bahan-baru.json");

const HALAMAN = [
    { nama: "One Esports ID", host: "www.oneesports.id", kategori: "Esports", jalur: "/mobile-legends/", halaman: [1, 2, 3] },
    { nama: "Revival TV", host: "revivaltv.id", kategori: "Esports", jalur: "", halaman: [1, 2, 3] },
    { nama: "Esportsnesia", host: "esportsnesia.com", kategori: "Esports", jalur: "", halaman: [1, 2] },
    { nama: "Gamebrott", host: "gamebrott.com", kategori: "Gaming", jalur: "", halaman: [1, 2] },
    { nama: "Kincir", host: "kincir.com", kategori: "Gaming", jalur: "", halaman: [1, 2] }
];

const KATA_MPL = /(mpl|mobile legends|mlbb|rrq|onic|evos|bigetron|alter ego|geek fam|dewa united|rebels|fnatic|team liquid|aeron|mdl|msc|m-series|hero counter|emblem|jungle|turtle|lord|rank|meta|skin|hero baru|patch note|dyrennn|kairi|sanz|ferxiic|aboy|jess no limit)/i;

function ambil(url, timeout = 35000) {
    return new Promise((s, g) => {
        const req = https.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
                Accept: "application/json"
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

function teksDariHtml(html) {
    return String(html || "")
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<\/p>/gi, "\n\n")
        .replace(/<\/h[1-6]>/gi, "\n\n")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<[^>]+>/g, " ")
        .replace(/&#8217;|&rsquo;|&#8216;|&lsquo;/g, "'")
        .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
        .replace(/&#8211;|&#8212;|&ndash;|&mdash;/g, "-")
        .replace(/&#8230;|&hellip;/g, "...")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
        .replace(/&#0?39;|&apos;/g, "'")
        .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(parseInt(n, 10)))
        .replace(/[ \t]{2,}/g, " ")
        .split(/\n{2,}/)
        .map((p) => p.replace(/\s+/g, " ").trim())
        .filter((p) => p.length >= 40)
        .join("\n\n");
}

async function gambarFitur(host, pos) {
    if (pos.jetpack_featured_media_url) return pos.jetpack_featured_media_url;
    if (!pos.featured_media) return null;
    try {
        const j = JSON.parse(await ambil(`https://${host}/wp-json/wp/v2/media/${pos.featured_media}?_fields=source_url`));
        return j.source_url || null;
    } catch (_) { return null; }
}

(async () => {
    console.log("\n  ═══ TAMBAH BAHAN MPL / MOBILE LEGENDS ═══\n");

    const lama = fs.existsSync(BERKAS) ? JSON.parse(fs.readFileSync(BERKAS, "utf8")) : [];
    const dipakai = new Set(lama.map((x) => String(x.link).replace(/\/$/, "")));
    const judulAda = new Set(lama.map((x) => String(x.judulSumber).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()));

    // Judul berita yang sudah terbit juga dihindari
    {
        let dari = 0;
        while (true) {
            const { data } = await sb.from("news_articles").select("title,image_source_url").range(dari, dari + 499);
            if (!data || !data.length) break;
            data.forEach((a) => {
                if (a.image_source_url) dipakai.add(String(a.image_source_url).replace(/\/$/, ""));
                judulAda.add(String(a.title).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim());
            });
            dari += data.length;
            if (data.length < 500) break;
        }
    }

    const tambahan = [];

    for (const s of HALAMAN) {
        let dapat = 0;
        for (const hal of s.halaman) {
            try {
                const url = `https://${s.host}/wp-json/wp/v2/posts?per_page=100&page=${hal}` +
                    `&_fields=id,slug,link,title,date,excerpt,content,jetpack_featured_media_url,featured_media`;
                const j = JSON.parse(await ambil(url));
                if (!Array.isArray(j)) break;

                for (const pos of j) {
                    const link = String(pos.link || "");
                    if (!link) continue;
                    if (s.jalur && !link.includes(s.jalur)) continue;
                    const bersih = link.replace(/\/$/, "");
                    if (dipakai.has(bersih)) continue;

                    const judul = String((pos.title && pos.title.rendered) || "").replace(/<[^>]+>/g, "").trim();
                    if (!judul) continue;
                    const kunci = judul.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
                    if (judulAda.has(kunci)) continue;

                    const isi = teksDariHtml(pos.content && pos.content.rendered);
                    if (isi.length < 700) continue;
                    // HANYA bahan yang benar-benar bernuansa MPL/MLBB
                    if (!KATA_MPL.test(judul + " " + isi.slice(0, 900))) continue;

                    const gambar = await gambarFitur(s.host, pos);
                    dipakai.add(bersih);
                    judulAda.add(kunci);
                    tambahan.push({
                        judulSumber: judul,
                        link,
                        sumber: s.nama,
                        kategori: "Esports",
                        ringkas: teksDariHtml(pos.excerpt && pos.excerpt.rendered).slice(0, 320),
                        isi: isi.slice(0, 6000),
                        gambar,
                        tanggal: pos.date || null
                    });
                    dapat += 1;
                }
            } catch (e) {
                if (/429/.test(e.message)) { await new Promise((r) => setTimeout(r, 8000)); }
            }
            await new Promise((r) => setTimeout(r, 1200));   // jaga-jaga batas laju sumber
        }
        console.log(`  ${s.nama.padEnd(16)} +${dapat} bahan MPL`);
    }

    const semua = lama.concat(tambahan);
    fs.writeFileSync(BERKAS, JSON.stringify(semua, null, 2));

    const mpl = semua.filter((x) => KATA_MPL.test(x.judulSumber + " " + x.isi.slice(0, 600)));
    console.log(`\n  ═══ HASIL ═══`);
    console.log(`    bahan sebelumnya : ${lama.length}`);
    console.log(`    bahan MPL baru   : ${tambahan.length}`);
    console.log(`    total sekarang   : ${semua.length}`);
    console.log(`    terkait MPL/MLBB : ${mpl.length}`);
    console.log(`    bergambar        : ${semua.filter((x) => x.gambar).length}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
