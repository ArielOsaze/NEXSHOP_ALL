/*
  UJI SECTION GAME/ESPORT MEDIA BESAR
  ═══════════════════════════════════════════════════════════════════════

  Feed gaming kecil (Gamedaim, Gamebrott, Kincir) hanya memuat 10 item.
  Media besar punya SECTION khusus game/esport dengan puluhan item, tapi
  URL feed-nya perlu ditemukan lebih dulu. Skrip ini menguji banyak
  kemungkinan URL sekaligus dan melaporkan mana yang benar-benar hidup.

  Hasilnya dipakai untuk memilih sumber yang menghasilkan berita GAME &
  ESPORT dalam jumlah banyak.
*/

const https = require("https");

const KANDIDAT = [
    // Detik -- punya section games khusus
    ["Detik Games", "https://games.detik.com/rss", "Gaming"],
    ["Detik Games v2", "https://games.detik.com/index", "Gaming"],
    ["Detik Inet Games", "https://inet.detik.com/games/rss", "Gaming"],

    // CNN Indonesia -- section esport
    ["CNN Esport", "https://www.cnnindonesia.com/esport/rss", "Esports"],
    ["CNN Olahraga", "https://www.cnnindonesia.com/olahraga/rss", "Esports"],

    // Suara -- section games
    ["Suara Games", "https://www.suara.com/rss/games", "Gaming"],
    ["Suara Esports", "https://www.suara.com/rss/esports", "Esports"],
    ["Suara Tekno", "https://www.suara.com/rss/tekno", "Teknologi"],

    // Liputan6 -- section games
    ["Liputan6 Games", "https://www.liputan6.com/rss/games", "Gaming"],
    ["Liputan6 Tekno", "https://www.liputan6.com/rss/tekno", "Teknologi"],
    ["Liputan6 Esports", "https://www.liputan6.com/rss/esports", "Esports"],

    // Kumparan -- topic game
    ["Kumparan Games", "https://kumparan.com/topic/games/rss", "Gaming"],
    ["Kumparan Esports", "https://kumparan.com/topic/esports/rss", "Esports"],

    // IDN Times
    ["IDN Times Games", "https://www.idntimes.com/rss/games", "Gaming"],
    ["IDN Times Tech", "https://www.idntimes.com/rss/tech", "Teknologi"],

    // Okezone
    ["Okezone Games", "https://games.okezone.com/rss", "Gaming"],
    ["Okezone Techno", "https://techno.okezone.com/rss", "Teknologi"],

    // Antara
    ["ANTARA Olahraga", "https://www.antaranews.com/rss/olahraga.xml", "Esports"],

    // Media gaming internasional (untuk jumlah, tapi cek bahasanya)
    ["Dot Esports", "https://dotesports.com/feed", "Esports"],
    ["Esports Insider", "https://esportsinsider.com/feed", "Esports"],
    ["GamesIndustry.biz", "https://www.gamesindustry.biz/feed", "Gaming"],
    ["PC Gamer", "https://www.pcgamer.com/rss", "Gaming"],
    ["IGN", "https://feeds.ign.com/ign/all", "Gaming"],
    ["GameSpot", "https://www.gamespot.com/feeds/news/", "Gaming"],
    ["Polygon", "https://www.polygon.com/rss/index.xml", "Gaming"],
    ["Kotaku", "https://kotaku.com/rss", "Gaming"],
    ["Eurogamer", "https://www.eurogamer.net/feed", "Gaming"],
    ["VGC", "https://www.videogameschronicle.com/feed/", "Gaming"],

    // Gaming Indonesia lainnya
    ["KotakGame", "https://kotakgame.com/feed/", "Gaming"],
    ["Gamexran", "https://gamexran.com/feed/", "Gaming"],
    ["Nawala Game", "https://nawalagame.com/feed/", "Gaming"],
    ["Vexa Gaming", "https://vexagaming.com/feed/", "Gaming"],
    ["GamerWK", "https://gamerwk.com/feed/", "Gaming"],
    ["Kanal247", "https://www.kanal247.com/rss/game", "Gaming"],
    ["Beritagame", "https://beritagame.com/feed/", "Gaming"],
    ["Esportsnesia", "https://esportsnesia.com/feed/", "Esports"],
    ["Revivaltv", "https://revivaltv.id/feed/", "Esports"],
    ["Esportsku", "https://esportsku.com/feed/", "Esports"],
    ["Hybrid.co.id", "https://hybrid.co.id/feed/", "Gaming"],
    ["Kabargames", "https://kabargames.id/feed/", "Gaming"],
    ["Indogamers", "https://indogamers.com/feed/", "Gaming"],
    ["Teknoblank", "https://teknoblank.com/feed/", "Teknologi"]
];

function ambil(url) {
    return new Promise((selesai, gagal) => {
        const req = https.get(url, {
            headers: { "User-Agent": "Mozilla/5.0 (compatible; NexShopNews/1.0)", "Accept": "application/rss+xml, application/xml, text/xml, */*" },
            timeout: 12000
        }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume();
                const tujuan = res.headers.location.startsWith("http") ? res.headers.location : new URL(res.headers.location, url).href;
                return ambil(tujuan).then(selesai).catch(gagal);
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
    console.log("\n  ═══ UJI SECTION GAME/ESPORT ═══\n");
    const hidup = [];
    let total = 0;

    for (const [nama, url, kategori] of KANDIDAT) {
        try {
            const xml = await ambil(url);
            const item = xml.match(/<item[\s\S]*?<\/item>/gi) || xml.match(/<entry[\s\S]*?<\/entry>/gi) || [];
            if (!item.length) { console.log(`  ⚠  ${nama.padEnd(20)} 0 item (bukan RSS)`); continue; }

            // Hitung berapa yang bahasanya Indonesia (bukan Inggris)
            let indo = 0;
            const contoh = [];
            for (const b of item) {
                const judul = bersihkan((b.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "");
                const kataIng = (judul.match(/\b(the|and|with|for|from|this|that|will|has|are|was|new|how|why|what|after|before|over|into|its|his|her|you|your|can|not)\b/gi) || []).length;
                const total2 = judul.split(/\s+/).length;
                const inggris = total2 > 4 && kataIng / total2 > 0.25;
                // Tanda bahasa Indonesia: kata khas
                const khasIndo = /\b(yang|dan|di|ke|dari|untuk|dengan|ini|itu|tidak|akan|bisa|ada|adalah|pada|juga|sudah|lebih|dalam|bisa|wajib|harus|kamu|kita|kami|mereka)\b/i.test(judul);
                if (!inggris || khasIndo) { indo++; if (contoh.length < 1) contoh.push(judul.slice(0, 46)); }
            }

            total += item.length;
            hidup.push({ nama, url, kategori, item: item.length, indo });
            const tanda = indo / item.length > 0.5 ? "✅" : "⚠️ ";
            console.log(`  ${tanda} ${nama.padEnd(20)} ${String(item.length).padStart(3)} item · ${String(indo).padStart(3)} Indonesia  ${contoh[0] || ""}`);
        } catch (e) {
            console.log(`  ❌ ${nama.padEnd(20)} ${e.message}`);
        }
    }

    console.log(`\n  ═══ RINGKASAN ═══`);
    console.log(`    feed hidup: ${hidup.length} dari ${KANDIDAT.length}`);
    console.log(`    total item: ${total}`);
    console.log(`\n  ═══ FEED LAYAK PAKAI (mayoritas Indonesia) ═══`);
    hidup.filter((h) => h.indo / h.item > 0.5).sort((a, b) => b.item - a.item)
        .forEach((h) => console.log(`    { nama: "${h.nama}", url: "${h.url}", kategori: "${h.kategori}" },   // ${h.item} item`));
    console.log("");
})();
