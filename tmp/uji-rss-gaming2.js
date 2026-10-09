/*
  UJI ULANG RSS GAMING — SIMPAN HASIL PENUH KE BERKAS
  ═══════════════════════════════════════════════════════════════════════

  Uji sebelumnya dipotong `tail`, jadi daftar feed yang HIDUP di bagian awal
  hilang. Skrip ini menyimpan hasil penuh supaya bisa dibaca bertahap.

  Tujuan: menentukan feed mana yang dipakai untuk memperbanyak berita
  Mobile Legends dan MPL ID.
*/

const https = require("https");
const http = require("http");
const fs = require("fs");

const KANDIDAT = [
    { nama: "Esports.id", url: "https://esports.id/rss" },
    { nama: "Esports.id feed", url: "https://esports.id/feed" },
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
    { nama: "Suara Games", url: "https://www.suara.com/rss/game" },
    { nama: "JPNN Games", url: "https://www.jpnn.com/index.php?mib=rss&id=59" },
    { nama: "Berita Games", url: "https://beritagames.com/feed" },
    { nama: "Medcom Esports", url: "https://www.medcom.id/rss/esports" },
    { nama: "Hitekno", url: "https://www.hitekno.com/rss" },
    { nama: "Mobitekno", url: "https://mobitekno.com/feed" },
    { nama: "Jagat Review", url: "https://jagatreview.com/feed" },
    { nama: "Droidlime", url: "https://droidlime.com/feed" },
    { nama: "Techno.id", url: "https://www.techno.id/rss" },
    { nama: "GosuGamers", url: "https://www.gosugamers.net/feed" },
    { nama: "Esports Insider", url: "https://esportsinsider.com/feed" },
    { nama: "Dexerto", url: "https://www.dexerto.com/feed" },
    { nama: "Dot Esports", url: "https://dotesports.com/feed" },
    { nama: "The Esports Advocate", url: "https://theesportsadvocate.com/feed" },
    { nama: "TalkEsport", url: "https://www.talkesport.com/feed" },
    { nama: "Game Rant", url: "https://gamerant.com/feed" },
    { nama: "Eurogamer", url: "https://www.eurogamer.net/feed" },
    { nama: "PC Gamer", url: "https://www.pcgamer.com/rss" },
    { nama: "Rock Paper Shotgun", url: "https://www.rockpapershotgun.com/feed" },
    { nama: "GameSpot", url: "https://www.gamespot.com/feeds/game-news" },
    { nama: "IGN", url: "https://feeds.ign.com/ign/all" }
];

const KATA_ML = ["mobile legends", "mpl", "mlbb", "moonton", "land of dawn", "bang bang",
    "evos", "onic", "rrq", "alter ego", "bigetron", "dewa united", "geek fam",
    "team liquid id", "esports", "esport", "turnamen", "liga"];

function ambil(url, timeoutMs = 15000, kedalaman = 0) {
    return new Promise((resolve) => {
        if (kedalaman > 4) return resolve({ status: 0, isi: "", error: "terlalu banyak pengalihan" });
        const lib = url.startsWith("https") ? https : http;
        const req = lib.get(url, {
            headers: { "User-Agent": "Mozilla/5.0 (NexShopEditorial/1.0)" },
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

function ambilItem(xml) {
    const item = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
    return item.map((it) => {
        const j = it.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
        const l = it.match(/<link[^>]*href=["']([^"']+)["']/i) || it.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
        const d = it.match(/<description[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i)
            || it.match(/<summary[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/summary>/i);
        return {
            judul: j ? j[1].replace(/<[^>]+>/g, "").replace(/&[a-z]+;/gi, " ").trim() : "",
            tautan: l ? l[1].trim() : "",
            ringkas: d ? d[1].replace(/<[^>]+>/g, "").replace(/&[a-z]+;/gi, " ").trim() : ""
        };
    });
}

(async () => {
    const laporan = [];

    for (const k of KANDIDAT) {
        const r = await ambil(k.url);
        if (r.status !== 200 || !r.isi || r.isi.length < 500) {
            laporan.push({ nama: k.nama, url: k.url, status: "MATI", sebab: r.status || r.error });
            continue;
        }
        const item = ambilItem(r.isi);
        if (item.length === 0) {
            laporan.push({ nama: k.nama, url: k.url, status: "BUKAN RSS" });
            continue;
        }
        const relevan = item.filter((it) => KATA_ML.some((kata) => it.judul.toLowerCase().includes(kata)));
        laporan.push({
            nama: k.nama, url: k.url, status: "HIDUP",
            item: item.length, relevan: relevan.length,
            judulRelevan: relevan.slice(0, 8).map((x) => x.judul.slice(0, 90))
        });
    }

    fs.writeFileSync(__dirname + "/hasil-rss-gaming.json", JSON.stringify(laporan, null, 2), "utf8");

    // Ringkas ke layar
    const hidup = laporan.filter((x) => x.status === "HIDUP");
    console.log(`\n  HIDUP: ${hidup.length} dari ${KANDIDAT.length}\n`);
    hidup.sort((a, b) => b.relevan - a.relevan);
    hidup.forEach((h) => {
        console.log(`  ${String(h.relevan).padStart(3)} relevan / ${String(h.item).padStart(3)} item  ${h.nama}`);
    });
    const total = hidup.reduce((s, h) => s + h.relevan, 0);
    console.log(`\n  total judul relevan: ${total}`);
    console.log(`  daftar penuh: tmp/hasil-rss-gaming.json\n`);
})().catch((e) => console.log("  ❌ " + e.message));
