/*
  CARI BERITA ML/MPL LEWAT GOOGLE NEWS RSS
  ═══════════════════════════════════════════════════════════════════════

  Feed biasa hanya membawa 10-100 judul per media, dan yang membahas
  Mobile Legends/MPL sangat sedikit. Google News RSS mencari di puluhan
  ribu media sekaligus, jadi hasilnya jauh lebih banyak.

  ARAHAN PEMILIK TOKO:
    "banyakin berita seputer ml dan mpl berita wajib isinya layaknya berita"

  Skrip ini menguji banyak kata pencarian sekaligus dan melaporkan:
    - berapa berita ditemukan per kata pencarian
    - tautan aslinya (untuk diambil isinya nanti)
    - sebaran medianya
*/

const https = require("https");
const fs = require("fs");

// Kata pencarian yang diuji
const PENCARIAN = [
    "MPL Indonesia",
    "Mobile Legends",
    "MLBB",
    "MPL ID Season 18",
    "MOONTON",
    "esports Indonesia",
    "turnamen Mobile Legends",
    "EVOS Legends",
    "ONIC Esports",
    "RRQ Hoshi",
    "Bigetron",
    "Alter Ego esports",
    "Team Liquid ID",
    "Dewa United Esports",
    "Geek Fam",
    "MSC Mobile Legends",
    "M6 Mobile Legends",
    "joki Mobile Legends",
    "update Mobile Legends",
    "hero Mobile Legends",
    "skin Mobile Legends",
    "patch Mobile Legends",
    "MPL playoff",
    "Free Fire esports",
    "PUBG Mobile esports",
    "Valorant Indonesia",
    "Dota 2 Indonesia",
    "CS2 esports",
    "Genshin Impact update",
    "game mobile terbaru",
    "review game terbaru",
    "esports SEA Games",
    "turnamen esports Indonesia",
    "ligi esports",
    "Mobile Legends bang bang turnamen"
];

function ambil(url, timeoutMs = 20000, kedalaman = 0) {
    return new Promise((resolve) => {
        if (kedalaman > 4) return resolve({ status: 0, isi: "", error: "terlalu banyak pengalihan" });
        const lib = url.startsWith("https") ? https : require("http");
        const req = lib.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
                "Accept-Language": "id-ID,id;q=0.9,en;q=0.8"
            },
            timeout: timeoutMs
        }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                let tujuan;
                try { tujuan = new URL(res.headers.location, url).toString(); }
                catch (e) { return resolve({ status: 0, isi: "", error: "pengalihan rusak" }); }
                res.resume();
                return ambil(tujuan, timeoutMs, kedalaman + 1).then(resolve);
            }
            let d = "";
            res.on("data", (c) => { d += c; });
            res.on("end", () => resolve({ status: res.statusCode, isi: d }));
        });
        req.on("error", (e) => resolve({ status: 0, isi: "", error: e.message }));
        req.on("timeout", () => { req.destroy(); resolve({ status: 0, isi: "", error: "timeout" }); });
    });
}

function uraiItem(xml) {
    const item = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
    return item.map((it) => {
        const j = it.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
        const l = it.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
        const d = it.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i);
        const s = it.match(/<source[^>]*>([\s\S]*?)<\/source>/i);
        return {
            judul: j ? j[1].replace(/<[^>]+>/g, "").trim() : "",
            tautan: l ? l[1].trim() : "",
            tanggal: d ? d[1].trim() : "",
            media: s ? s[1].replace(/<[^>]+>/g, "").trim() : ""
        };
    });
}

(async () => {
    console.log(`\n  ═══ CARI DI GOOGLE NEWS (${PENCARIAN.length} kata pencarian) ═══\n`);

    const semua = [];
    const terlihat = new Set();   // hindari judul kembar

    for (const q of PENCARIAN) {
        const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=id&gl=ID&ceid=ID:id`;
        const r = await ambil(url);

        if (r.status !== 200 || !r.isi) {
            console.log(`  ❌ ${q.padEnd(34)} ${r.status || r.error}`);
            continue;
        }

        const item = uraiItem(r.isi);
        let baru = 0;
        for (const it of item) {
            if (!it.judul) continue;
            // Buang judul yang persis sama (Google sering mengulang)
            const kunci = it.judul.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 60);
            if (terlihat.has(kunci)) continue;
            terlihat.add(kunci);
            semua.push({ ...it, pencarian: q });
            baru++;
        }

        console.log(`  ✅ ${q.padEnd(34)} ${String(item.length).padStart(3)} item  (${baru} baru)`);
    }

    // Sebaran media
    const media = {};
    semua.forEach((s) => { if (s.media) media[s.media] = (media[s.media] || 0) + 1; });

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     total berita terkumpul : ${semua.length}`);
    console.log(`     jumlah media           : ${Object.keys(media).length}`);

    console.log(`\n     media terbanyak:`);
    Object.entries(media).sort((a, b) => b[1] - a[1]).slice(0, 18).forEach(([m, n]) =>
        console.log(`       ${String(n).padStart(3)}  ${m}`));

    fs.writeFileSync(__dirname + "/hasil-google-news.json", JSON.stringify(semua, null, 2), "utf8");
    console.log(`\n     disimpan: tmp/hasil-google-news.json\n`);

    console.log(`     contoh judul:`);
    semua.slice(0, 12).forEach((s) => console.log(`       · ${s.judul.slice(0, 78)}`));
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
