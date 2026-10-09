/*
  UJI SUMBER RSS KHUSUS GAMING / ESPORTS / ML-MPL
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "lanjut tambahkan lagi berita up to 500 banyakin berita seputer ml dan
     mpl berita wajib isinya layaknya berita"

  Sumber yang ada sekarang didominasi berita teknologi umum. Supaya berita
  seputar Mobile Legends dan MPL banyak, perlu feed dari media yang memang
  memberitakan game dan esports.

  Skrip ini menguji banyak kandidat feed sekaligus, lalu melaporkan:
    - feed mana yang hidup
    - berapa item yang dibawa
    - berapa item yang benar-benar membahas ML / MPL / esports / game
*/

const https = require("https");
const http = require("http");

const KANDIDAT = [
    // ── Media game & esports Indonesia ──
    { nama: "Esports.id", url: "https://esports.id/rss" },
    { nama: "Esports.id (feed)", url: "https://esports.id/feed" },
    { nama: "ONE Esports ID", url: "https://www.oneesports.id/feed" },
    { nama: "Ligagame", url: "https://ligagame.id/feed" },
    { nama: "Gamebrott", url: "https://gamebrott.com/feed" },
    { nama: "Hybrid.co.id", url: "https://hybrid.co.id/feed" },
    { nama: "GamerWK", url: "https://www.gamerwk.com/feed" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/feed" },
    { nama: "Revivaltv", url: "https://revivaltv.id/feed" },
    { nama: "Dunia Games", url: "https://duniagames.co.id/rss" },
    { nama: "Kincir", url: "https://kincir.com/rss" },
    { nama: "Nawala Games", url: "https://nawalagames.com/feed" },
    { nama: "Tekno Kompas", url: "https://tekno.kompas.com/rss" },
    { nama: "Okezone Techno", url: "https://techno.okezone.com/rss" },
    { nama: "Suara Games", url: "https://www.suara.com/rss/game" },
    { nama: "Kumparan Tech", url: "https://kumparan.com/rss/topic/teknologi" },
    { nama: "JPNN Games", url: "https://www.jpnn.com/index.php?mib=rss&id=59" },
    { nama: "Berita Games", url: "https://beritagames.com/feed" },
    { nama: "Medcom Esports", url: "https://www.medcom.id/rss/esports" },
    { nama: "Liputan6 Gaming", url: "https://www.liputan6.com/rss/tekno" },
    { nama: "IDN Times Gaming", url: "https://www.idntimes.com/rss/tech" },
    { nama: "Hitekno", url: "https://www.hitekno.com/rss" },
    { nama: "Mobitekno", url: "https://mobitekno.com/feed" },
    { nama: "Jagat Review", url: "https://jagatreview.com/feed" },
    { nama: "Droidlime", url: "https://droidlime.com/feed" },
    { nama: "Gizmologi", url: "https://gizmologi.id/feed" },
    { nama: "DailySocial", url: "https://dailysocial.id/feed" },
    { nama: "Techno.id", url: "https://www.techno.id/rss" },
    // ── Situs resmi / penyelenggara (biasanya punya bagian berita) ──
    { nama: "MPL ID berita", url: "https://mpl.id/rss" },
    { nama: "MOONTON berita", url: "https://www.moonton.com/rss" },
    { nama: "GosuGamers", url: "https://www.gosugamers.net/feed" },
    { nama: "Esports Insider", url: "https://esportsinsider.com/feed" },
    { nama: "Dexerto", url: "https://www.dexerto.com/feed" },
    { nama: "Dot Esports", url: "https://dotesports.com/feed" },
    { nama: "Esports News UK", url: "https://esports-news.co.uk/feed" },
    { nama: "The Esports Advocate", url: "https://theesportsadvocate.com/feed" },
    { nama: "TalkEsport", url: "https://www.talkesport.com/feed" },
    { nama: "ONE Esports", url: "https://www.oneesports.gg/feed" },
    { nama: "Game Rant", url: "https://gamerant.com/feed" },
    { nama: "IGN", url: "https://feeds.ign.com/ign/all" },
    { nama: "Eurogamer", url: "https://www.eurogamer.net/feed" },
    { nama: "PC Gamer", url: "https://www.pcgamer.com/rss" },
    { nama: "Rock Paper Shotgun", url: "https://www.rockpapershotgun.com/feed" },
    { nama: "GameSpot", url: "https://www.gamespot.com/feeds/game-news" }
];

const KATA_ML = ["mobile legends", "mpl", "mlbb", "moonton", "ml id", "land of dawn",
    "bang bang", "evos", "onic", "rrq", "alter ego", "bigetron", "dewa united",
    "geek fam", "team liquid id", "ae ", "btr", "fanny", "ling ", "esports"];

function ambil(url, timeoutMs = 15000, kedalaman = 0) {
    return new Promise((resolve) => {
        if (kedalaman > 4) return resolve({ status: 0, isi: "", error: "terlalu banyak pengalihan" });
        const lib = url.startsWith("https") ? https : http;
        const req = lib.get(url, {
            headers: { "User-Agent": "Mozilla/5.0 (NexShopEditorial/1.0)" },
            timeout: timeoutMs
        }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                // Pengalihan bisa berupa jalur relatif ("/feed"), bukan URL penuh.
                // Wajib diselesaikan terhadap URL asal, kalau tidak Node menolaknya.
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

function hitungItem(xml) {
    const item = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
    const entry = xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
    return item.length || entry.length;
}

function ambilJudul(xml) {
    const judul = [];
    const item = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
    for (const it of item) {
        const m = it.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
        if (m) judul.push(m[1].replace(/<[^>]+>/g, "").trim());
    }
    return judul;
}

(async () => {
    console.log(`\n  ═══ UJI ${KANDIDAT.length} SUMBER RSS ═══\n`);

    const hidup = [];

    for (const k of KANDIDAT) {
        const r = await ambil(k.url);

        if (r.status !== 200 || !r.isi || r.isi.length < 500) {
            console.log(`  ❌ ${k.nama.padEnd(22)} ${r.status || r.error || "kosong"}`);
            continue;
        }

        const n = hitungItem(r.isi);
        if (n === 0) {
            console.log(`  ❌ ${k.nama.padEnd(22)} bukan RSS (0 item)`);
            continue;
        }

        const judul = ambilJudul(r.isi);
        const relevan = judul.filter((j) => {
            const s = j.toLowerCase();
            return KATA_ML.some((kata) => s.includes(kata));
        });

        hidup.push({ nama: k.nama, url: k.url, item: n, relevan: relevan.length, contoh: relevan.slice(0, 3) });

        const tanda = relevan.length > 0 ? "✅" : "➖";
        console.log(`  ${tanda} ${k.nama.padEnd(22)} ${String(n).padStart(3)} item  ${String(relevan.length).padStart(3)} relevan ML/MPL`);
        relevan.slice(0, 2).forEach((j) => console.log(`       · ${j.slice(0, 68)}`));
    }

    // ── Ringkasan ──
    const adaRelevan = hidup.filter((h) => h.relevan > 0);
    const totalRelevan = adaRelevan.reduce((s, h) => s + h.relevan, 0);

    console.log(`\n  ═══ RINGKASAN ═══`);
    console.log(`     feed hidup            : ${hidup.length} dari ${KANDIDAT.length}`);
    console.log(`     feed dengan berita ML : ${adaRelevan.length}`);
    console.log(`     total item relevan ML : ${totalRelevan}`);
    console.log(`\n     TERBAIK:`);
    adaRelevan.sort((a, b) => b.relevan - a.relevan).slice(0, 12).forEach((h) =>
        console.log(`       ${String(h.relevan).padStart(3)} relevan  ${h.nama}  ${h.url}`));
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
