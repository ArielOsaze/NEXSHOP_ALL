const https = require("https");
const fs = require("fs");
const path = require("path");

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

function kunciJudul(judul) {
    return String(judul || "")
        .replace(/<[^>]+>/g, "")
        .replace(/&#8211;|&#8212;|&ndash;|&mdash;/g, "-")
        .replace(/&#8217;|&rsquo;/g, "'")
        .replace(/&#8216;|&lsquo;/g, "'")
        .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
        .replace(/&amp;/g, "&")
        .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(parseInt(n, 10)))
        .replace(/&nbsp;/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase()
        .replace(/[\u2010-\u2015\u2212]/g, "-")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}

(async () => {
    const bahan = JSON.parse(fs.readFileSync(path.resolve(__dirname, "..", "nexshop-backend", "editorial", "bahan-100.json"), "utf8"));

    const raw = await ambil("https://revivaltv.id/wp-json/wp/v2/posts?per_page=100&page=1&_embed");
    const posts = JSON.parse(raw);

    console.log(`  artikel dari API: ${posts.length}`);
    console.log(`  bahan-100       : ${bahan.length}\n`);

    const kunciApi = new Set();
    for (const a of posts) {
        const j = (a.title && a.title.rendered) || "";
        kunciApi.add(kunciJudul(j));
    }

    // Cek berapa yang cocok
    let cocok = 0;
    const tidakCocok = [];
    for (const b of bahan) {
        if (kunciApi.has(kunciJudul(b.judul))) cocok++;
        else tidakCocok.push(b);
    }

    console.log(`  COCOK    : ${cocok}`);
    console.log(`  TIDAK    : ${tidakCocok.length}\n`);

    console.log("  ── 8 judul yang TIDAK cocok ──");
    tidakCocok.slice(0, 8).forEach((b) => {
        console.log(`    bahan : ${JSON.stringify(b.judul.slice(0, 62))}`);
        console.log(`    kunci : ${JSON.stringify(kunciJudul(b.judul).slice(0, 62))}`);
    });

    console.log("\n  ── 8 judul dari API ──");
    [...kunciApi].slice(0, 8).forEach((k) => console.log(`    ${JSON.stringify(k.slice(0, 62))}`));

    // Cari kemiripan: ambil 40 karakter pertama
    console.log("\n  ── uji kemiripan 40 karakter pertama ──");
    const kunciApiArr = [...kunciApi];
    let mirip = 0;
    for (const b of tidakCocok) {
        const k = kunciJudul(b.judul).slice(0, 40);
        if (kunciApiArr.some((x) => x.slice(0, 40) === k)) mirip++;
    }
    console.log(`    cocok kalau dibanding 40 karakter pertama: ${mirip}`);
})().catch((e) => console.log("  ❌ " + e.message));
