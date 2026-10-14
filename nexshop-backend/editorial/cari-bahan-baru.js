/*
  AMBIL BAHAN MENTAH BERITA BARU (100 berita)
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "tambah 100 berita lagi ... banyakin mpl id"

  ATURAN YANG DIPATUHI
    - Bahan mentah HANYA dari REST API terbuka (bukan membuka halaman
      dengan bot, bukan situs yang memblokir)
    - Yang diambil: fakta + gambar fitur pilihan penulis sumbernya
    - Isi berita nanti DITULIS ULANG dari nol oleh redaksi (tidak menyalin)
    - Berita yang tautannya sudah ada di basis data DILEWATI supaya tidak
      ada berita kembar

  HASIL
    bahan-baru.json  -- daftar bahan siap tulis, dikelompokkan per kategori
      { judulSumber, link, sumber, kategori, ringkas, isi, gambar, tanggal }

  PEMAKAIAN (di server)
    node editorial/cari-bahan-baru.js
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const sb = require("../config/db");

// Jatah per sumber -- disusun supaya MPL/esports paling banyak, sesuai
// permintaan "banyakin mpl id"
const SUMBER = [
    { nama: "One Esports ID", host: "www.oneesports.id", kategori: "Esports", ambil: 60, jalur: "/mobile-legends/" },
    { nama: "One Esports ID", host: "www.oneesports.id", kategori: "Esports", ambil: 30, jalur: "/valorant/" },
    { nama: "Revival TV", host: "revivaltv.id", kategori: "Esports", ambil: 30, jalur: "" },
    { nama: "Kincir", host: "kincir.com", kategori: "Gaming", ambil: 25, jalur: "" },
    { nama: "Gamebrott", host: "gamebrott.com", kategori: "Gaming", ambil: 25, jalur: "" },
    { nama: "Esportsnesia", host: "esportsnesia.com", kategori: "Esports", ambil: 20, jalur: "" },
    { nama: "Hybrid", host: "hybrid.co.id", kategori: "Teknologi", ambil: 25, jalur: "" },
    { nama: "Gizmologi", host: "gizmologi.id", kategori: "Teknologi", ambil: 25, jalur: "" },
    { nama: "Selular", host: "selular.id", kategori: "Teknologi", ambil: 25, jalur: "" },
    { nama: "Jagat Review", host: "jagatreview.com", kategori: "Teknologi", ambil: 20, jalur: "" }
];

function ambil(url, timeout = 30000) {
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
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#0?39;|&apos;/g, "'")
        .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(parseInt(n, 10)))
        .replace(/[ \t]{2,}/g, " ")
        .split(/\n{2,}/)
        .map((p) => p.replace(/\s+/g, " ").trim())
        .filter((p) => p.length >= 40)
        .join("\n\n");
}

/* Gambar fitur: jalur tercepat lewat jetpack_featured_media_url, kalau tidak
   ada baru minta ke endpoint media. */
async function gambarFitur(host, pos) {
    if (pos.jetpack_featured_media_url) return pos.jetpack_featured_media_url;
    if (!pos.featured_media) return null;
    try {
        const j = JSON.parse(await ambil(`https://${host}/wp-json/wp/v2/media/${pos.featured_media}?_fields=source_url,media_details`));
        return j.source_url || (j.media_details && j.media_details.sizes && j.media_details.sizes.large && j.media_details.sizes.large.source_url) || null;
    } catch (_) { return null; }
}

(async () => {
    console.log("\n  ═══ AMBIL BAHAN MENTAH BERITA BARU ═══\n");

    // Tautan yang sudah dipakai -- supaya tidak ada berita kembar
    const dipakai = new Set();
    {
        let dari = 0;
        while (true) {
            const { data } = await sb.from("news_articles").select("image_source_url,title").range(dari, dari + 499);
            if (!data || !data.length) break;
            data.forEach((a) => {
                if (a.image_source_url) dipakai.add(String(a.image_source_url).replace(/\/$/, ""));
                if (a.title) dipakai.add("judul:" + String(a.title).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim());
            });
            dari += data.length;
            if (data.length < 500) break;
        }
    }
    console.log(`  tautan/judul yang sudah dipakai: ${dipakai.size}\n`);

    const hasil = [];
    const sudah = new Set();

    for (const s of SUMBER) {
        process.stdout.write(`  ${s.nama.padEnd(16)} ${String(s.jalur || "/").padEnd(16)} `);
        let dapat = 0;
        try {
            const url = `https://${s.host}/wp-json/wp/v2/posts?per_page=${Math.min(100, s.ambil * 2)}&_fields=id,slug,link,title,date,excerpt,content,jetpack_featured_media_url,featured_media,categories`;
            const j = JSON.parse(await ambil(url));
            if (!Array.isArray(j)) { console.log("bukan daftar"); continue; }

            for (const pos of j) {
                if (dapat >= s.ambil) break;
                const link = String(pos.link || "");
                if (!link) continue;
                if (s.jalur && !link.includes(s.jalur)) continue;
                const bersih = link.replace(/\/$/, "");
                if (dipakai.has(bersih) || sudah.has(bersih)) continue;

                const judul = String((pos.title && pos.title.rendered) || "").replace(/<[^>]+>/g, "").trim();
                if (!judul) continue;
                if (dipakai.has("judul:" + judul.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim())) continue;

                const isi = teksDariHtml(pos.content && pos.content.rendered);
                if (isi.length < 700) continue;      // bahan terlalu tipis untuk jadi berita panjang

                const gambar = await gambarFitur(s.host, pos);
                sudah.add(bersih);
                hasil.push({
                    judulSumber: judul,
                    link,
                    sumber: s.nama,
                    kategori: s.kategori,
                    ringkas: teksDariHtml(pos.excerpt && pos.excerpt.rendered).slice(0, 320),
                    isi: isi.slice(0, 6000),
                    gambar,
                    tanggal: pos.date || null
                });
                dapat += 1;
            }
        } catch (e) {
            console.log("gagal: " + e.message);
            continue;
        }
        console.log(`${dapat} bahan`);
        await new Promise((r) => setTimeout(r, 400));
    }

    const keluar = path.resolve(__dirname, "bahan-baru.json");
    fs.writeFileSync(keluar, JSON.stringify(hasil, null, 2));

    const perKategori = {};
    hasil.forEach((x) => { perKategori[x.kategori] = (perKategori[x.kategori] || 0) + 1; });
    const bergambar = hasil.filter((x) => x.gambar).length;

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`    total bahan       : ${hasil.length}`);
    console.log(`    ada gambar fitur  : ${bergambar}`);
    console.log(`    tanpa gambar      : ${hasil.length - bergambar}`);
    console.log(`    per kategori      : ${Object.entries(perKategori).map(([k, v]) => k + " " + v).join(" · ")}`);
    console.log(`    📄 ${keluar}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
