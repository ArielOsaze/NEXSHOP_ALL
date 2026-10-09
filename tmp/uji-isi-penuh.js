/*
  UJI AMBIL ISI PENUH DARI TAUTAN RSS ASLI
  ═══════════════════════════════════════════════════════════════════════

  Google News tidak bisa dipakai (tautan dibungkus). Jadi sumbernya RSS
  langsung media, yang <link>-nya berisi tautan ASLI.

  ARAHAN PEMILIK TOKO:
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang koreksi
     smua berita yg km buat sblmnya dan pake format terbaru yg wajib
     layaknya berita yg panjang boleh ada dua foto atau lebih wajib layak
     berita profesional"

  Untuk menulis berita panjang, bahannya harus lengkap. Skrip ini menguji
  apakah isi artikel penuh bisa diambil dari tautan asli, dan mengukur
  panjangnya.

  Yang diuji: feed yang tadi terbukti hidup dan membawa berita ML/MPL.
*/

const https = require("https");
const http = require("http");
const fs = require("fs");
const libIsi = require("../nexshop-backend/editorial/lib-isi-artikel.js");

const FEED = [
    { nama: "Revivaltv", url: "https://revivaltv.id/feed/" },
    { nama: "Detik Inet", url: "https://inet.detik.com/rss" },
    { nama: "GenPI", url: "https://www.genpi.co/feed" },
    { nama: "Uzone", url: "https://uzone.id/feed" },
    { nama: "KINCIR", url: "https://kincir.com/rss" },
    { nama: "JPNN", url: "https://www.jpnn.com/rss" },
    { nama: "Dexerto", url: "https://www.dexerto.com/feed/" },
    { nama: "The Esports Advocate", url: "https://theesportsadvocate.com/feed/" },
    { nama: "Gamerant", url: "https://gamerant.com/feed/" }
];

const KATA_ML = ["mobile legends", "mpl", "mlbb", "moonton", "evos", "onic", "rrq",
    "alter ego", "bigetron", "dewa united", "geek fam", "team liquid id",
    "esports", "esport", "turnamen", "liga", "game", "gaming"];

function ambil(url, timeoutMs = 16000, kedalaman = 0) {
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

function uraiFeed(xml) {
    const item = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
    return item.map((it) => {
        const j = it.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
        const l = it.match(/<link[^>]*href=["']([^"']+)["']/i) || it.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
        return {
            judul: j ? j[1].replace(/<[^>]+>/g, "").replace(/&[a-z]+;/gi, " ").trim() : "",
            tautan: l ? l[1].trim() : ""
        };
    });
}

(async () => {
    console.log(`\n  ═══ UJI ISI PENUH DARI TAUTAN RSS ═══\n`);

    // Kumpulkan kandidat dari semua feed
    const kandidat = [];
    for (const f of FEED) {
        const r = await ambil(f.url);
        if (r.status !== 200 || !r.isi) { console.log(`  ❌ ${f.nama}: ${r.status || r.error}`); continue; }

        const item = uraiFeed(r.isi).filter((it) =>
            it.tautan && !it.tautan.includes("news.google") &&
            KATA_ML.some((k) => it.judul.toLowerCase().includes(k)));

        console.log(`  ✅ ${f.nama.padEnd(22)} ${item.length} kandidat relevan`);
        item.slice(0, 3).forEach((it) => kandidat.push({ ...it, media: f.nama }));
    }

    console.log(`\n  total kandidat: ${kandidat.length}\n`);
    if (kandidat.length === 0) return;

    console.log(`  ═══ AMBIL ISI PENUH ═══\n`);

    const hasil = [];
    for (const k of kandidat.slice(0, 12)) {
        console.log(`  ── ${k.judul.slice(0, 64)}`);
        console.log(`     ${k.media}  ${k.tautan.slice(0, 72)}`);

        try {
            const isi = await libIsi.ambilIsiPenuh(k.tautan);
            if (isi && isi.paragraf && isi.paragraf.length > 0) {
                const panjang = isi.paragraf.join(" ").length;
                const tanda = panjang >= 2000 ? "✅" : (panjang >= 800 ? "➖" : "⚠️ ");
                console.log(`     ${tanda} ${panjang} karakter, ${isi.paragraf.length} paragraf`);
                console.log(`        "${String(isi.paragraf[0]).slice(0, 86)}..."`);
                hasil.push({ ...k, panjang, paragraf: isi.paragraf.length, contoh: isi.paragraf.slice(0, 3) });
            } else {
                console.log(`     ⚠️  isi tidak terbaca`);
            }
        } catch (e) {
            console.log(`     ❌ ${e.message.slice(0, 56)}`);
        }
        console.log("");
        await new Promise((r) => setTimeout(r, 1300));
    }

    console.log(`  ═══ RINGKASAN ═══`);
    console.log(`     dicoba        : 12`);
    console.log(`     terbaca       : ${hasil.length}`);
    if (hasil.length) {
        const rata = Math.round(hasil.reduce((s, h) => s + h.panjang, 0) / hasil.length);
        console.log(`     rata-rata     : ${rata} karakter`);
        console.log(`     >= 2000 kar   : ${hasil.filter((h) => h.panjang >= 2000).length}`);
        console.log(`     >= 3000 kar   : ${hasil.filter((h) => h.panjang >= 3000).length}`);

        console.log(`\n     per media:`);
        const per = {};
        hasil.forEach((h) => {
            per[h.media] = per[h.media] || { n: 0, total: 0 };
            per[h.media].n++; per[h.media].total += h.panjang;
        });
        Object.entries(per).forEach(([m, v]) =>
            console.log(`       ${m.padEnd(22)} ${v.n} berita, rata-rata ${Math.round(v.total / v.n)} karakter`));
    }

    fs.writeFileSync(__dirname + "/uji-isi-penuh.json", JSON.stringify(hasil, null, 2), "utf8");
    console.log(`\n     disimpan: tmp/uji-isi-penuh.json\n`);
})().catch((e) => console.log("  ❌ " + e.message));
