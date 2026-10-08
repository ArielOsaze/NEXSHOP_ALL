/*
  UJI FEED GAMING & ESPORT INDONESIA
  ═══════════════════════════════════════════════════════════════════════

  MASALAH YANG DIPERBAIKI DI SINI:

  1. Portal ini berbahasa Indonesia, tapi 19 berita dari DailySocial
     judulnya INGGRIS + EMOJI, contoh:
       "Kargo Goes Electric 🔌, Fore Compounds Profitably 💰, Barito Powers"
     Itu siaran ringkasan berbahasa Inggris. Tidak pantas di portal
     berbahasa Indonesia.

  2. Kata kunci penyaring terlalu longgar. Akibatnya berita SEPAK BOLA
     ikut masuk ("Timnas Juara", "FIFA ASEAN Cup") padahal yang diminta
     adalah berita GAME, ESPORT, dan TEKNOLOGI.

  Skrip ini menguji feed khusus game/esport berbahasa Indonesia, supaya
  berita yang masuk benar-benar sesuai topik portal.
*/

const https = require("https");

const KANDIDAT = [
    ["Duniaku", "https://duniaku.com/feed/", "Gaming"],
    ["Gamebrott", "https://gamebrott.com/feed/", "Gaming"],
    ["Gamedaim", "https://www.gamedaim.com/feed/", "Gaming"],
    ["Esports.id", "https://www.esports.id/feed/", "Esports"],
    ["Kincir", "https://kincir.com/rss", "Gaming"],
    ["Hitekno", "https://www.hitekno.com/feed/", "Teknologi"],
    ["Gizmologi", "https://gizmologi.id/feed/", "Teknologi"],
    ["Jagat Review", "https://jagatreview.com/feed/", "Gaming"],
    ["Sinyal.id", "https://sinyal.id/feed/", "Teknologi"],
    ["Selular", "https://selular.id/feed/", "Teknologi"],
    ["Trenologi", "https://trenologi.com/feed/", "Teknologi"],
    ["Uzone", "https://uzone.id/feed/", "Teknologi"],
    ["Kompas Tekno", "https://tekno.kompas.com/rss", "Teknologi"],
    ["Kompas Bola", "https://bola.kompas.com/rss", "Esports"],
    ["Medcom Teknologi", "https://www.medcom.id/rss/teknologi", "Teknologi"],
    ["Beritasatu Teknologi", "https://www.beritasatu.com/rss/teknologi", "Teknologi"],
    ["Investor Teknologi", "https://investor.id/rss/teknologi", "Teknologi"],
    ["Kabar24 Teknologi", "https://kabar24.bisnis.com/rss/teknologi", "Teknologi"],
    ["Harianjogja Teknologi", "https://www.harianjogja.com/rss/teknologi", "Teknologi"],
    ["Elshinta Teknologi", "https://elshinta.com/rss/teknologi", "Teknologi"],
    ["Solopos Teknologi", "https://www.solopos.com/rss/teknologi", "Teknologi"],
    ["iNews Teknologi", "https://www.inews.id/rss/techno", "Teknologi"],
    ["IDN Times Tech", "https://www.idntimes.com/rss/tech", "Teknologi"],
    ["Fimela Tech", "https://www.fimela.com/rss/tech", "Teknologi"],
    ["Fortune Indonesia", "https://www.fortuneidn.com/rss", "Teknologi"],
    ["Sindo Olahraga", "https://sports.sindonews.com/rss", "Esports"]
];

// Kata kunci KHUSUS game & esport -- lebih ketat dari sebelumnya.
// Yang diuji: apakah feed ini menghasilkan berita yang BENAR-BENAR soal
// game/esport, bukan sekadar "liga" atau "timnas" (itu sepak bola).
const GAME_ESPORT = /\b(game|gaming|gamer|esport|esports|esport?|mlbb|mobile legends|ml\s?bb|mpl|dota|valorant|pubg|free fire|ffws|genshin|honkai|pokemon|nintendo|playstation|xbox|steam|epic games|riot|moonton|garena|tencent|roblox|minecraft|fortnite|call of duty|codm|aov|arena of valor|honor of kings|hok|league of legends|wild rift|efootball|fifa mobile|turnamen game|liga game|tim esport|roster|player|scrim|patch|update game|rilis game|konsol|handheld|game baru)\b/i;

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
    console.log("\n  ═══ UJI FEED GAME/ESPORT INDONESIA ═══\n");
    const hasil = [];
    let totalGame = 0;

    for (const [nama, url, kategori] of KANDIDAT) {
        try {
            const xml = await ambil(url);
            const item = xml.match(/<item[\s\S]*?<\/item>/gi) || xml.match(/<entry[\s\S]*?<\/entry>/gi) || [];
            if (!item.length) { console.log(`  ⚠  ${nama.padEnd(22)} 0 item`); continue; }

            let game = 0, inggris = 0;
            const contoh = [];
            for (const b of item) {
                const judul = bersihkan((b.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "");
                const desk = bersihkan((b.match(/<description[^>]*>([\s\S]*?)<\/description>/i) || [])[1] || "");
                if (GAME_ESPORT.test(judul + " " + desk)) {
                    game++;
                    // Cek bahasa: kalau kata Inggris lebih banyak, tandai
                    const kataInggris = (judul.match(/\b(the|and|with|for|from|this|that|will|has|are|was|new|how|why|what|after|before|over|into|its|his|her)\b/gi) || []).length;
                    const kataTotal = judul.split(/\s+/).length;
                    if (kataTotal > 4 && kataInggris / kataTotal > 0.3) inggris++;
                    if (contoh.length < 1) contoh.push(judul.slice(0, 50));
                }
            }
            totalGame += game;
            hasil.push({ nama, url, kategori, item: item.length, game, inggris });
            const tanda = game > 0 ? "✅" : "⚠️ ";
            console.log(`  ${tanda} ${nama.padEnd(22)} ${String(item.length).padStart(3)} item · ${String(game).padStart(3)} game/esport${inggris ? " · " + inggris + " INGGRIS" : ""}  ${contoh[0] || ""}`);
        } catch (e) {
            console.log(`  ❌ ${nama.padEnd(22)} ${e.message}`);
        }
    }

    console.log(`\n  ═══ RINGKASAN ═══`);
    console.log(`    TOTAL berita game/esport: ${totalGame}`);
    console.log(`\n  ═══ FEED LAYAK PAKAI (game > 0, tanpa judul Inggris) ═══`);
    hasil.filter((h) => h.game > 0 && h.inggris === 0).sort((a, b) => b.game - a.game)
        .forEach((h) => console.log(`    { nama: "${h.nama}", url: "${h.url}", kategori: "${h.kategori}" },   // ${h.game} berita`));
    console.log("");
})();
