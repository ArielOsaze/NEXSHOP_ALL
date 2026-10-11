const https = require("https");
const fs = require("fs");
const path = require("path");

function ambil(url) {
    return new Promise((selesai, gagal) => {
        https.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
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
        }).on("error", gagal);
    });
}

function bersih(judul) {
    return String(judul || "")
        .replace(/<!\[CDATA\[|\]\]>/g, "")
        .replace(/&#8211;|&#8212;|&ndash;|&mdash;/g, "-")
        .replace(/&#8217;|&rsquo;/g, "'")
        .replace(/&#8220;|&#8221;/g, '"')
        .replace(/&amp;/g, "&")
        .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(parseInt(n, 10)))
        .replace(/\s+/g, " ").trim();
}

function kunci(j) {
    return bersih(j).toLowerCase().replace(/[\u2010-\u2015\u2212]/g, "-").replace(/[^a-z0-9]+/g, " ").trim();
}

(async () => {
    const bahan = JSON.parse(fs.readFileSync(path.resolve(__dirname, "..", "nexshop-backend", "editorial", "bahan-100.json"), "utf8"));

    const xml = await ambil("https://revivaltv.id/tag/mpl-id/feed/");
    const items = xml.match(/<item[\s\S]*?<\/item>/gi) || [];

    console.log("  ═══ JUDUL DARI RSS revivaltv/tag/mpl-id ═══");
    const kunciRss = [];
    for (const blok of items.slice(0, 5)) {
        const mt = blok.match(/<title>([\s\S]*?)<\/title>/i);
        if (!mt) continue;
        const j = bersih(mt[1]);
        kunciRss.push(kunci(j));
        console.log("    " + JSON.stringify(j.slice(0, 72)));
        console.log("      kunci: " + JSON.stringify(kunci(j).slice(0, 72)));
    }

    console.log("");
    console.log("  ═══ COCOKKAN DENGAN bahan-100 (5 pertama) ═══");
    for (const b of bahan.slice(0, 5)) {
        const k = kunci(b.judul);
        const adaDiRss = kunciRss.includes(k);
        console.log("    " + JSON.stringify(b.judul.slice(0, 60)));
        console.log("      kunci : " + JSON.stringify(k.slice(0, 60)));
        console.log("      cocok : " + (adaDiRss ? "YA" : "TIDAK"));
        if (!adaDiRss) {
            // Cari yang paling mirip
            const mirip = kunciRss.find((x) => x.slice(0, 30) === k.slice(0, 30));
            console.log("      mirip : " + (mirip ? JSON.stringify(mirip.slice(0, 60)) : "(tidak ada)"));
        }
    }
})().catch((e) => console.log("  ❌ " + e.message));
