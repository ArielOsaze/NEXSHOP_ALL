/*
  CARI RSS MEDIA GAMING/ESPORTS INDONESIA YANG HIDUP
  ═══════════════════════════════════════════════════════════════════════

  Google News tidak bisa dipakai: kode tautannya tidak lagi menyimpan URL
  asli, dan description-nya tidak memuat tautan keluar. Jadi sumber berita
  harus RSS langsung media -- di sana <link> berisi tautan ASLI yang bisa
  dibuka untuk mengambil isi penuh.

  ARAHAN PEMILIK TOKO:
    "banyakin berita seputer ml dan mpl"
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang"

  Untuk dua hal itu, yang dibutuhkan adalah media yang:
    (a) memberitakan Mobile Legends / MPL secara rutin
    (b) menyediakan isi artikel penuh yang bisa dibaca (bukan berlangganan)

  Skrip ini menguji banyak bentuk URL feed untuk tiap media (karena satu
  media bisa punya beberapa bentuk: /feed, /rss, /rss.xml, ?feed=rss2),
  lalu melaporkan mana yang benar-benar hidup dan berapa berita ML/MPL
  yang dibawanya.
*/

const https = require("https");
const http = require("http");
const fs = require("fs");

// Setiap media diuji dengan beberapa bentuk URL feed
const MEDIA = [
    { nama: "Esports.id", bentuk: ["https://esports.id/feed", "https://esports.id/rss", "https://www.esports.id/feed", "https://esports.id/feed/"] },
    { nama: "Ligagame", bentuk: ["https://ligagame.id/feed", "https://www.ligagame.id/feed", "https://ligagame.id/rss", "https://ligagame.id/feed/"] },
    { nama: "KINCIR", bentuk: ["https://kincir.com/rss", "https://kincir.com/feed", "https://www.kincir.com/rss"] },
    { nama: "Revivaltv", bentuk: ["https://revivaltv.id/feed", "https://revivaltv.id/rss", "https://www.revivaltv.id/feed"] },
    { nama: "Gamebrott", bentuk: ["https://gamebrott.com/feed", "https://gamebrott.com/rss", "https://www.gamebrott.com/feed"] },
    { nama: "Hybrid", bentuk: ["https://hybrid.co.id/feed", "https://hybrid.co.id/rss", "https://www.hybrid.co.id/feed"] },
    { nama: "GamerWK", bentuk: ["https://www.gamerwk.com/feed", "https://gamerwk.com/feed", "https://www.gamerwk.com/rss"] },
    { nama: "Esportsnesia", bentuk: ["https://esportsnesia.com/feed", "https://www.esportsnesia.com/feed", "https://esportsnesia.com/rss"] },
    { nama: "Dunia Games", bentuk: ["https://duniagames.co.id/rss", "https://duniagames.co.id/feed", "https://www.duniagames.co.id/rss"] },
    { nama: "Nawala", bentuk: ["https://nawalagames.com/feed", "https://nawalagames.com/rss"] },
    { nama: "Suara Game", bentuk: ["https://www.suara.com/rss/game", "https://www.suara.com/rss/tekno", "https://www.suara.com/rss/esports"] },
    { nama: "JPNN", bentuk: ["https://www.jpnn.com/index.php?mib=rss&id=59", "https://www.jpnn.com/rss"] },
    { nama: "Medcom", bentuk: ["https://www.medcom.id/rss/esports", "https://www.medcom.id/rss/teknologi"] },
    { nama: "Hitekno", bentuk: ["https://www.hitekno.com/rss", "https://www.hitekno.com/feed"] },
    { nama: "Mobitekno", bentuk: ["https://mobitekno.com/feed", "https://mobitekno.com/rss"] },
    { nama: "Jagat Review", bentuk: ["https://jagatreview.com/feed", "https://jagatreview.com/rss"] },
    { nama: "Droidlime", bentuk: ["https://droidlime.com/feed", "https://droidlime.com/rss"] },
    { nama: "Techno.id", bentuk: ["https://www.techno.id/rss", "https://www.techno.id/feed"] },
    { nama: "Uzone", bentuk: ["https://www.uzone.id/feed", "https://uzone.id/feed", "https://www.uzone.id/rss"] },
    { nama: "GenPI", bentuk: ["https://www.genpi.co/feed", "https://genpi.co/feed"] },
    { nama: "Topik.id", bentuk: ["https://topik.id/feed", "https://www.topik.id/feed"] },
    { nama: "Liputan6 Tekno", bentuk: ["https://www.liputan6.com/rss/tekno", "https://www.liputan6.com/rss/esports"] },
    { nama: "IDN Times", bentuk: ["https://www.idntimes.com/rss/tech", "https://www.idntimes.com/rss/game"] },
    { nama: "Kompas Tekno", bentuk: ["https://tekno.kompas.com/rss", "https://tekno.kompas.com/feed"] },
    { nama: "Okezone Techno", bentuk: ["https://techno.okezone.com/rss", "https://techno.okezone.com/feed"] },
    { nama: "Kumparan", bentuk: ["https://kumparan.com/rss/topic/teknologi", "https://kumparan.com/rss/topic/esports"] },
    { nama: "ANTARA Tekno", bentuk: ["https://www.antaranews.com/rss/tekno.xml", "https://www.antaranews.com/rss/olahraga.xml"] },
    { nama: "VIVA Tekno", bentuk: ["https://www.viva.co.id/rss/tekno", "https://www.viva.co.id/rss"] },
    { nama: "Detik Inet", bentuk: ["https://inet.detik.com/rss", "https://sport.detik.com/rss"] },
    { nama: "Tribun News", bentuk: ["https://www.tribunnews.com/rss", "https://www.tribunnews.com/techno/rss"] },
    { nama: "Republika", bentuk: ["https://www.republika.co.id/rss/teknologi", "https://www.republika.co.id/rss/olahraga"] },
    { nama: "Katadata", bentuk: ["https://katadata.co.id/rss", "https://katadata.co.id/feed"] },
    { nama: "DailySocial", bentuk: ["https://dailysocial.id/feed", "https://dailysocial.id/rss"] },
    { nama: "Gizmologi", bentuk: ["https://gizmologi.id/feed", "https://gizmologi.id/rss"] },
    { nama: "Sindonews Tekno", bentuk: ["https://tekno.sindonews.com/rss", "https://tekno.sindonews.com/feed"] },
    { nama: "Bisnis Tekno", bentuk: ["https://teknologi.bisnis.com/rss", "https://teknologi.bisnis.com/feed"] },
    { nama: "CNN Teknologi", bentuk: ["https://www.cnnindonesia.com/teknologi/rss", "https://www.cnnindonesia.com/olahraga/rss"] },
    { nama: "Gamerant", bentuk: ["https://gamerant.com/feed"] },
    { nama: "Dexerto", bentuk: ["https://www.dexerto.com/feed", "https://www.dexerto.com/esports/feed"] },
    { nama: "Dot Esports", bentuk: ["https://dotesports.com/feed", "https://dotesports.com/mobile-legends/feed"] },
    { nama: "Esports Insider", bentuk: ["https://esportsinsider.com/feed"] },
    { nama: "TalkEsport", bentuk: ["https://www.talkesport.com/feed"] },
    { nama: "ONE Esports", bentuk: ["https://www.oneesports.gg/feed", "https://www.oneesports.gg/mobile-legends/feed"] },
    { nama: "Esports.net", bentuk: ["https://www.esports.net/feed"] },
    { nama: "GosuGamers", bentuk: ["https://www.gosugamers.net/feed"] },
    { nama: "The Esports Advocate", bentuk: ["https://theesportsadvocate.com/feed"] }
];

const KATA_ML = ["mobile legends", "mpl", "mlbb", "moonton", "land of dawn", "bang bang",
    "evos", "onic", "rrq", "alter ego", "bigetron", "dewa united", "geek fam",
    "team liquid id", "esports", "esport", "turnamen", "liga", "ml "];

function ambil(url, timeoutMs = 14000, kedalaman = 0) {
    return new Promise((resolve) => {
        if (kedalaman > 4) return resolve({ status: 0, isi: "", error: "pengalihan berlebih" });
        const lib = url.startsWith("https") ? https : http;
        const req = lib.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
                "Accept": "application/rss+xml, application/xml, text/xml, */*",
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
            res.on("end", () => resolve({ status: res.statusCode, isi: d, akhir: url }));
        });
        req.on("error", (e) => resolve({ status: 0, isi: "", error: e.message }));
        req.on("timeout", () => { req.destroy(); resolve({ status: 0, isi: "", error: "timeout" }); });
    });
}

/** Ambil item + tautan ASLI dari sebuah feed. */
function uraiFeed(xml) {
    const item = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
    return item.map((it) => {
        const j = it.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
        const l = it.match(/<link[^>]*href=["']([^"']+)["']/i) || it.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
        const d = it.match(/<description[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i)
            || it.match(/<summary[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/summary>/i)
            || it.match(/<content:encoded[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/content:encoded>/i);
        return {
            judul: j ? j[1].replace(/<[^>]+>/g, "").replace(/&[a-z]+;/gi, " ").trim() : "",
            tautan: l ? l[1].trim() : "",
            ringkas: d ? d[1].replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/gi, " ").replace(/\s+/g, " ").trim() : ""
        };
    });
}

(async () => {
    console.log(`\n  ═══ UJI ${MEDIA.length} MEDIA ═══\n`);

    const laporan = [];

    for (const m of MEDIA) {
        let terbaik = null;

        for (const url of m.bentuk) {
            const r = await ambil(url);
            if (r.status !== 200 || !r.isi || r.isi.length < 400) continue;

            const item = uraiFeed(r.isi);
            if (item.length === 0) continue;

            // Hanya hitung yang tautannya ASLI (bukan pembungkus)
            const asli = item.filter((it) => it.tautan && !it.tautan.includes("news.google"));
            const relevan = asli.filter((it) => KATA_ML.some((k) => it.judul.toLowerCase().includes(k)));

            terbaik = {
                nama: m.nama, url: r.akhir || url,
                item: asli.length, relevan: relevan.length,
                contoh: relevan.slice(0, 4).map((x) => x.judul.slice(0, 78)),
                adaRingkas: asli.filter((x) => x.ringkas.length > 200).length
            };
            break;   // bentuk pertama yang hidup sudah cukup
        }

        if (terbaik) {
            laporan.push(terbaik);
            const tanda = terbaik.relevan > 0 ? "✅" : "➖";
            console.log(`  ${tanda} ${m.nama.padEnd(20)} ${String(terbaik.item).padStart(3)} item  ${String(terbaik.relevan).padStart(3)} ML/MPL  (ringkas panjang: ${terbaik.adaRingkas})`);
            console.log(`      ${terbaik.url}`);
            terbaik.contoh.slice(0, 2).forEach((c) => console.log(`       · ${c}`));
        } else {
            laporan.push({ nama: m.nama, status: "MATI" });
            console.log(`  ❌ ${m.nama.padEnd(20)} semua bentuk URL mati`);
        }
    }

    // ── Ringkasan ──
    const hidup = laporan.filter((x) => x.item > 0);
    const adaML = hidup.filter((x) => x.relevan > 0);

    console.log(`\n  ═══ RINGKASAN ═══`);
    console.log(`     media hidup        : ${hidup.length} dari ${MEDIA.length}`);
    console.log(`     punya berita ML/MPL: ${adaML.length}`);
    console.log(`     total item ML/MPL  : ${adaML.reduce((s, h) => s + h.relevan, 0)}`);

    console.log(`\n     TERBAIK (ML/MPL):`);
    adaML.sort((a, b) => b.relevan - a.relevan).slice(0, 14).forEach((h) =>
        console.log(`       ${String(h.relevan).padStart(3)}  ${h.nama.padEnd(20)} ${h.url}`));

    fs.writeFileSync(__dirname + "/hasil-media-gaming.json", JSON.stringify(laporan, null, 2), "utf8");
    console.log(`\n     disimpan: tmp/hasil-media-gaming.json\n`);
})().catch((e) => console.log("  ❌ " + e.message));
