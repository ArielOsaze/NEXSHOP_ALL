/*
  KUMPULKAN BAHAN BERITA 7 HARI TERAKHIR
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "tambahin berita terkini 100 rilis dri berita seminggu terahkir
     highlight bagian berita yg ps5 bisa dimainin di pc"

  SUMBER
    RSS langsung media (terbukti terbuka):
      - CNN Indonesia Teknologi  (100 item, bahasa Indonesia)
      - Kincir                    (10 item)
      - PlayStation.Blog          (PS5/PC — bahan Inggris, ditulis ulang
                                   jadi bahasa Indonesia)
      - Push Square / PSU         (kabar PS di PC, cadangan)
    REST API WordPress (terbukti terbuka, bisa filter tanggal `after=`):
      - One Esports ID, Revival TV, Hybrid, Gizmologi, Selular, Gamebrott,
        Jagat Review, Esportsnesia

  FILTER
    - Hanya artikel yang terbit 8 hari terakhir
    - Judul/tautan yang sudah ada di basis data DILEWATI
    - Diberi tanda `ps5pc: true` kalau beritanya soal game PS dimainkan di
      PC / port PS ke PC / PlayStation di PC

  HASIL
    bahan-7hari.json
      [{ judulSumber, link, sumber, kategori, ringkas, isi, gambar, tanggal, ps5pc }]

  PEMAKAIAN (di server)
    node editorial/cari-bahan-7hari.js
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const sb = require("../config/db");

const JEDA = 500;

function ambil(url, t = 30000) {
    return new Promise((a, b) => {
        const r = https.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
                Accept: "application/json,application/rss+xml,text/xml,text/html,*/*"
            },
            timeout: t
        }, (x) => {
            if (x.statusCode >= 300 && x.statusCode < 400 && x.headers.location) {
                x.resume();
                const n = x.headers.location.startsWith("http") ? x.headers.location : new URL(x.headers.location, url).href;
                return ambil(n, t).then(a).catch(b);
            }
            if (x.statusCode !== 200) { x.resume(); return b(new Error("HTTP " + x.statusCode)); }
            const p = [];
            x.on("data", (c) => p.push(c));
            x.on("end", () => a(Buffer.concat(p)));
        });
        r.on("error", b);
        r.on("timeout", () => { r.destroy(); b(new Error("timeout")); });
    });
}

function teksBersih(html) {
    return String(html || "")
        .replace(/<!\[CDATA\[|\]\]>/g, "")
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<\/p>/gi, "\n\n")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<[^>]+>/g, " ")
        .replace(/&#8217;|&rsquo;/g, "'")
        .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
        .replace(/&#8211;|&#8212;/g, "-")
        .replace(/&#8230;/g, "...")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
        .replace(/&#0?39;|&apos;/g, "'")
        .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(parseInt(n, 10)))
        .replace(/\s+/g, " ")
        .trim();
}

function gambarDariHtml(html, gambarUtama) {
    const hasil = [];
    const pola = /<img\b[^>]*?>/gi;
    let cocok;
    while ((cocok = pola.exec(String(html || ""))) !== null) {
        const tag = cocok[0];
        const src = (tag.match(/\bsrc\s*=\s*["']([^"']+)["']/i) || [])[1]
            || (tag.match(/\bdata-src\s*=\s*["']([^"']+)["']/i) || [])[1];
        if (!src || src.startsWith("data:")) continue;
        if (/gravatar|avatar|logo|icon|emoji|spacer|pixel|badge|banner-iklan/i.test(src)) continue;
        if (gambarUtama && src === gambarUtama) continue;
        if (!hasil.includes(src)) hasil.push(src);
        if (hasil.length >= 3) break;
    }
    return hasil;
}

const PS5PC = /(ps5|playstation).*(pc|komputer)|(pc|komputer).*(ps5|playstation)|(port(ing|ed)?|hadir|rilis|tayang|menuju).*(pc|steam|epic)/i;

/* ── RSS/Atom ── */
const FEED = [
    { nama: "CNN Indonesia", url: "https://www.cnnindonesia.com/teknologi/rss", kategori: "Teknologi" },
    { nama: "Kincir", url: "https://kincir.com/feed", kategori: "Gaming" },
    { nama: "PlayStation Blog", url: "https://blog.playstation.com/feed/", kategori: "Gaming" },
    { nama: "Push Square", url: "https://www.pushsquare.com/feeds/latest/", kategori: "Gaming" },
    { nama: "Jagat Play", url: "https://jagatplay.com/feed/", kategori: "Gaming" }
];

function parseFeed(xml) {
    const itemRe = /<item>([\s\S]*?)<\/item>|<entry>([\s\S]*?)<\/entry>/gi;
    const out = [];
    let m;
    while ((m = itemRe.exec(xml)) !== null) {
        const blok = m[1] || m[2];
        const ambilTag = (nama) => {
            const r = new RegExp(`<${nama}[^>]*>([\\s\\S]*?)<\\/${nama}>`, "i");
            const c = blok.match(r);
            return c ? teksBersih(c[1]).slice(0, 600) : "";
        };
        const link = ambilTag("link").split(/\s+/)[0] || (blok.match(/<link[^>]*href="([^"]+)"/i) || [])[1] || "";
        const gambar = (blok.match(/<media:content[^>]*url="([^"]+)"/i) || blok.match(/<enclosure[^>]*url="([^"]+)"/i) || blok.match(/<media:thumbnail[^>]*url="([^"]+)"/i) || [])[1] || "";
        out.push({
            judulSumber: ambilTag("title"),
            link: link.replace(/\?utm[^"]*$/, ""),
            ringkas: ambilTag("description").slice(0, 320),
            gambar: gambar,
            tanggal: ambilTag("pubDate") || ambilTag("published") || ambilTag("updated")
        });
    }
    return out;
}

function tanggalKeIso(t) {
    const d = new Date(t);
    return isNaN(d.getTime()) ? null : d.toISOString();
}

/* ── REST WordPress ── */
const REST = [
    { nama: "One Esports ID", host: "www.oneesports.id", kategori: "Esports", jalur: "" },
    { nama: "Revival TV", host: "revivaltv.id", kategori: "Esports", jalur: "" },
    { nama: "Gamebrott", host: "gamebrott.com", kategori: "Gaming", jalur: "" },
    { nama: "Esportsnesia", host: "esportsnesia.com", kategori: "Esports", jalur: "" },
    { nama: "Hybrid", host: "hybrid.co.id", kategori: "Teknologi", jalur: "" },
    { nama: "Gizmologi", host: "gizmologi.id", kategori: "Teknologi", jalur: "" },
    { nama: "Selular", host: "selular.id", kategori: "Teknologi", jalur: "" },
    { nama: "Jagat Review", host: "jagatreview.com", kategori: "Teknologi", jalur: "" }
];

async function ambilRest(host, afterIso) {
    const u = `https://${host}/wp-json/wp/v2/posts?per_page=60&after=${encodeURIComponent(afterIso)}&orderby=date&order=desc&_fields=id,slug,link,title,date,excerpt,content,jetpack_featured_media_url,featured_media`;
    const raw = await ambil(u);
    if (!raw) return [];
    try { return JSON.parse(raw.toString("utf8")) || []; } catch (_) { return []; }
}

async function gambarMedia(host, id) {
    if (!id) return null;
    const raw = await ambil(`https://${host}/wp-json/wp/v2/media/${id}?_fields=source_url,media_details`);
    if (!raw) return null;
    try {
        const m = JSON.parse(raw.toString("utf8"));
        if (m.media_details && m.media_details.sizes) {
            const p = m.media_details.sizes.large || m.media_details.sizes.full || m.media_details.sizes.medium_large;
            if (p && p.source_url) return p.source_url;
        }
        return m.source_url || null;
    } catch (_) { return null; }
}

(async () => {
    console.log("\n  ═══ KUMPULKAN BAHAN 7 HARI ═══\n");

    const batas = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString();
    console.log(`  batas tanggal: ${batas.slice(0, 10)} (8 hari terakhir)\n`);

    // Tautan + judul yang sudah dipakai
    const dipakai = new Set();
    {
        let dari = 0;
        while (true) {
            const { data } = await sb.from("news_articles").select("title,image_source_url").range(dari, dari + 499);
            if (!data || !data.length) break;
            data.forEach((a) => {
                if (a.image_source_url) dipakai.add(String(a.image_source_url).replace(/\/$/, ""));
                dipakai.add("judul:" + String(a.title || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim());
            });
            dari += data.length;
            if (data.length < 500) break;
        }
    }

    const hasil = [];
    const sudah = new Set();

    // 1. Feed RSS
    for (const f of FEED) {
        try {
            const raw = await ambil(f.url);
            if (!raw) { console.log(`  ${f.nama.padEnd(20)} gagal`); continue; }
            const items = parseFeed(raw.toString("utf8"));
            let masuk = 0;
            for (const it of items) {
                if (!it.link || !it.judulSumber) continue;
                const iso = tanggalKeIso(it.tanggal);
                if (!iso || iso < batas) continue;
                const bersih = it.link.replace(/\/$/, "");
                if (dipakai.has(bersih) || sudah.has(bersih)) continue;
                const kunci = it.judulSumber.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
                if (dipakai.has("judul:" + kunci)) continue;
                sudah.add(bersih);
                hasil.push({
                    judulSumber: it.judulSumber.slice(0, 160),
                    link: bersih,
                    sumber: f.nama,
                    kategori: f.kategori,
                    ringkas: it.ringkas,
                    isi: "",   // diisi penulis dari fakta judul+ringkas, atau fetch lanjutan
                    gambar: it.gambar,
                    galeri: [],
                    tanggal: iso,
                    ps5pc: PS5PC.test(it.judulSumber + " " + it.ringkas)
                });
                masuk += 1;
            }
            console.log(`  ${f.nama.padEnd(20)} ${masuk} bahan baru`);
        } catch (e) {
            console.log(`  ${f.nama.padEnd(20)} galat: ${e.message.slice(0, 40)}`);
        }
        await new Promise((r) => setTimeout(r, JEDA));
    }

    // 2. REST WordPress
    for (const s of REST) {
        try {
            const daftar = await ambilRest(s.host, batas);
            let masuk = 0;
            for (const pos of daftar) {
                const link = String(pos.link || "");
                if (!link) continue;
                const bersih = link.replace(/\/$/, "");
                if (dipakai.has(bersih) || sudah.has(bersih)) continue;
                const judul = String((pos.title && pos.title.rendered) || "").replace(/<[^>]+>/g, "").trim();
                if (!judul) continue;
                const kunci = judul.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
                if (dipakai.has("judul:" + kunci)) continue;
                const isi = teksBersih(pos.content && pos.content.rendered);
                if (isi.length < 600) continue;

                const gambar = pos.jetpack_featured_media_url || await gambarMedia(s.host, pos.featured_media);

                sudah.add(bersih);
                hasil.push({
                    judulSumber: judul.slice(0, 160),
                    link: bersih,
                    sumber: s.nama,
                    kategori: s.kategori,
                    ringkas: teksBersih(pos.excerpt && pos.excerpt.rendered).slice(0, 320),
                    isi: isi.slice(0, 4500),
                    gambar,
                    galeri: gambarDariHtml(pos.content && pos.content.rendered, gambar),
                    tanggal: pos.date || null,
                    ps5pc: PS5PC.test(judul + " " + isi.slice(0, 1500))
                });
                masuk += 1;
            }
            console.log(`  ${s.nama.padEnd(20)} ${masuk} bahan baru`);
        } catch (e) {
            console.log(`  ${s.nama.padEnd(20)} galat: ${e.message.slice(0, 40)}`);
        }
        await new Promise((r) => setTimeout(r, JEDA));
    }

    hasil.sort((a, b) => (b.tanggal || "").localeCompare(a.tanggal || ""));

    const berkas = path.resolve(__dirname, "bahan-7hari.json");
    fs.writeFileSync(berkas, JSON.stringify(hasil, null, 2));

    const ps5pc = hasil.filter((x) => x.ps5pc);
    const perSumber = {};
    hasil.forEach((x) => { perSumber[x.sumber] = (perSumber[x.sumber] || 0) + 1; });

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`    total bahan      : ${hasil.length}`);
    console.log(`    bernada PS5-PC   : ${ps5pc.length}`);
    console.log(`    bergambar        : ${hasil.filter((x) => x.gambar).length}`);
    console.log(`    per sumber       : ${Object.entries(perSumber).map(([k, v]) => k + " " + v).join(" · ")}`);
    if (ps5pc.length) {
        console.log("\n  bahan PS5-PC:");
        ps5pc.slice(0, 10).forEach((x) => console.log(`    - ${x.judulSumber.slice(0, 70)} (${x.sumber})`));
    }
    console.log(`    📄 ${berkas}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
