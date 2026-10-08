/*
  UJI BANYAK SUMBER RSS
  ═══════════════════════════════════════════════════════════════════════

  MASALAH: RSS ANTARA hanya memberi 17 berita relevan. Targetnya 100-500.
  Satu feed RSS biasanya cuma memuat 10-50 item terakhir, jadi untuk
  mencapai 100-500 diperlukan BANYAK feed.

  Skrip ini menguji puluhan feed sekaligus dan melaporkan:
    - status HTTP (200 = hidup)
    - jumlah item
    - berapa yang relevan (game/esport/teknologi)
    - contoh judul

  Yang dipakai nanti hanya feed yang benar-benar hidup DAN relevan.
*/

const https = require("https");

const KANDIDAT = [
    // Kantor berita & media besar (teknologi)
    ["ANTARA Tekno", "https://www.antaranews.com/rss/tekno.xml", "Teknologi"],
    ["ANTARA Olahraga", "https://www.antaranews.com/rss/olahraga.xml", "Esports"],
    ["ANTARA Ekonomi", "https://www.antaranews.com/rss/ekonomi.xml", "Teknologi"],
    ["ANTARA Hiburan", "https://www.antaranews.com/rss/hiburan.xml", "Gaming"],
    ["ANTARA Terkini", "https://www.antaranews.com/rss/terkini.xml", "Teknologi"],
    ["ANTARA Top News", "https://www.antaranews.com/rss/top-news.xml", "Teknologi"],
    ["ANTARA Metropolitan", "https://www.antaranews.com/rss/metropolitan.xml", "Teknologi"],
    ["ANTARA Nusantara", "https://www.antaranews.com/rss/nusantara.xml", "Teknologi"],

    ["CNN Indonesia Teknologi", "https://www.cnnindonesia.com/teknologi/rss", "Teknologi"],
    ["CNN Indonesia Olahraga", "https://www.cnnindonesia.com/olahraga/rss", "Esports"],
    ["CNN Indonesia Ekonomi", "https://www.cnnindonesia.com/ekonomi/rss", "Teknologi"],

    ["Kumparan Tech", "https://kumparan.com/kumparantech/rss", "Teknologi"],
    ["Kumparan Teknologi", "https://kumparan.com/topic/teknologi/rss", "Teknologi"],

    ["Detik Inet", "https://inet.detik.com/rss", "Teknologi"],
    ["Detik Sport", "https://sport.detik.com/rss", "Esports"],

    ["Suara Teknologi", "https://www.suara.com/rss/tekno", "Teknologi"],
    ["Suara Bola", "https://www.suara.com/rss/bola", "Esports"],

    ["Liputan6 Tekno", "https://www.liputan6.com/rss/tekno", "Teknologi"],
    ["Liputan6 Bola", "https://www.liputan6.com/rss/bola", "Esports"],

    ["Okezone Techno", "https://techno.okezone.com/rss", "Teknologi"],
    ["Sindonews Tekno", "https://tekno.sindonews.com/rss", "Teknologi"],

    ["Viva Teknologi", "https://www.viva.co.id/rss/teknologi", "Teknologi"],
    ["Republika Teknologi", "https://www.republika.co.id/rss/teknologi", "Teknologi"],

    ["Bisnis Teknologi", "https://teknologi.bisnis.com/rss", "Teknologi"],
    ["Katadata", "https://katadata.co.id/rss", "Teknologi"],
    ["Tempo Tekno", "https://tekno.tempo.co/rss", "Teknologi"],

    // Media khusus game & esport
    ["Esports.id", "https://www.esports.id/rss", "Esports"],
    ["Kincir", "https://kincir.com/rss", "Gaming"],
    ["Ligagame", "https://ligagame.com/feed", "Gaming"],
    ["Gizmologi", "https://gizmologi.id/feed", "Teknologi"],
    ["Tek.id", "https://www.tek.id/feed", "Teknologi"],
    ["Jagat Review", "https://jagatreview.com/feed", "Gaming"],
    ["Dailysocial", "https://dailysocial.id/feed", "Teknologi"],

    // Internasional (untuk menambah jumlah, berbahasa Inggris)
    ["Dot Esports", "https://dotesports.com/feed", "Esports"],
    ["Esports Insider", "https://esportsinsider.com/feed", "Esports"],
    ["The Verge", "https://www.theverge.com/rss/index.xml", "Teknologi"],
    ["TechCrunch", "https://techcrunch.com/feed", "Teknologi"],
    ["Ars Technica", "https://feeds.arstechnica.com/arstechnica/index", "Teknologi"],
    ["Engadget", "https://www.engadget.com/rss.xml", "Teknologi"],
    ["Wired", "https://www.wired.com/feed/rss", "Teknologi"]
];

const RELEVAN = /\b(game|gaming|esport|esports|mlbb|mobile legends|mpl|dota|valorant|pubg|free fire|fifa|efootball|turnamen|liga|timnas|teknologi|digital|internet|\bai\b|kecerdasan artifisial|startup|aplikasi|komputer|ponsel|smartphone|chip|data|siber|robot|konsol|playstation|xbox|nintendo|steam|server|cloud|kripto|blockchain|xinet|android|iphone|apple|google|microsoft|meta|nvidia|samsung)\b/i;

function ambil(url) {
    return new Promise((selesai, gagal) => {
        const req = https.get(url, {
            headers: { "User-Agent": "Mozilla/5.0 (compatible; NexShopNews/1.0)", "Accept": "application/rss+xml, application/xml, text/xml" },
            timeout: 15000
        }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume();
                return ambil(res.headers.location).then(selesai).catch(gagal);
            }
            if (res.statusCode !== 200) { res.resume(); return gagal(new Error("HTTP " + res.statusCode)); }
            let d = "";
            res.setEncoding("utf8");
            res.on("data", (c) => { d += c; });
            res.on("end", () => selesai(d));
        });
        req.on("timeout", () => { req.destroy(); gagal(new Error("timeout")); });
        req.on("error", gagal);
    });
}

function bersihkan(s) {
    return String(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/gi, " ").replace(/\s+/g, " ").trim();
}

(async () => {
    console.log("\n  ═══ UJI SUMBER RSS ═══\n");
    const hidup = [];
    let totalRelevan = 0;

    for (const [nama, url, kategori] of KANDIDAT) {
        try {
            const xml = await ambil(url);
            const item = xml.match(/<item[\s\S]*?<\/item>/gi) || xml.match(/<entry[\s\S]*?<\/entry>/gi) || [];
            if (!item.length) { console.log(`  ⚠  ${nama.padEnd(24)} 0 item (format bukan RSS/Atom)`); continue; }

            let relevan = 0;
            const contoh = [];
            for (const b of item) {
                const judul = bersihkan((b.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "");
                const desk = bersihkan((b.match(/<description[^>]*>([\s\S]*?)<\/description>/i) || [])[1] || "");
                if (RELEVAN.test(judul + " " + desk)) {
                    relevan++;
                    if (contoh.length < 1) contoh.push(judul.slice(0, 48));
                }
            }
            totalRelevan += relevan;
            hidup.push({ nama, url, kategori, item: item.length, relevan });
            const tanda = relevan > 0 ? "✅" : "⚠️ ";
            console.log(`  ${tanda} ${nama.padEnd(24)} ${String(item.length).padStart(3)} item · ${String(relevan).padStart(3)} relevan  ${contoh[0] || ""}`);
        } catch (e) {
            console.log(`  ❌ ${nama.padEnd(24)} ${e.message}`);
        }
    }

    console.log("\n  ═══ RINGKASAN ═══");
    console.log(`    feed hidup       : ${hidup.length} dari ${KANDIDAT.length}`);
    console.log(`    feed relevan     : ${hidup.filter((h) => h.relevan > 0).length}`);
    console.log(`    TOTAL BERITA     : ${totalRelevan}`);

    console.log("\n  ═══ FEED YANG DIPAKAI (relevan > 0) ═══");
    hidup.filter((h) => h.relevan > 0).sort((a, b) => b.relevan - a.relevan)
        .forEach((h) => console.log(`    { nama: "${h.nama}", url: "${h.url}", kategori: "${h.kategori}" },`));
    console.log("");
})();
