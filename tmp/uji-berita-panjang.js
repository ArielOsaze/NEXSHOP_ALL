/*
  UJI: BISA TIDAK MENDAPAT BERITA PANJANG DARI GOOGLE NEWS?
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang koreksi
     smua berita yg km buat sblmnya dan pake format terbaru yg wajib
     layaknya berita yg panjang boleh ada dua foto atau lebih wajib layak
     berita profesional"

  Rantai yang diuji di sini:
    1. Cari berita lewat Google News RSS  -> dapat judul + tautan ASLI
    2. Buka tautan aslinya               -> ambil isi artikel penuh
    3. Ukur panjangnya                   -> berapa karakter, berapa paragraf

  Kalau rantai ini bekerja, berita bisa ditulis dari isi yang benar-benar
  lengkap -- bukan dari ringkasan 120 karakter.

  Google News membungkus tautan dalam bentuk pengalihan. Skrip ini
  mengurai tautan aslinya dulu, karena yang dibungkus tidak bisa dibaca.
*/

const https = require("https");
const fs = require("fs");
const libIsi = require("../nexshop-backend/editorial/lib-isi-artikel.js");

function ambil(url, timeoutMs = 20000, kedalaman = 0) {
    return new Promise((resolve) => {
        if (kedalaman > 5) return resolve({ status: 0, isi: "", error: "terlalu banyak pengalihan" });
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
            res.on("end", () => resolve({ status: res.statusCode, isi: d, akhir: url }));
        });
        req.on("error", (e) => resolve({ status: 0, isi: "", error: e.message }));
        req.on("timeout", () => { req.destroy(); resolve({ status: 0, isi: "", error: "timeout" }); });
    });
}

/**
 * Google News membungkus tautan. Bentuknya:
 *   https://news.google.com/rss/articles/CBMi...?oc=5
 * Tautan aslinya tersimpan di dalam bagian yang bisa didekode (base64).
 * Fungsi ini mencoba beberapa cara, dan kalau semuanya gagal, kembalikan
 * apa adanya supaya masih bisa dicoba.
 */
async function bukaTautanAsli(tautanGoogle) {
    // Cara 1: ikuti pengalihan dari Google
    const r = await ambil(tautanGoogle, 15000);
    if (r.akhir && !r.akhir.includes("news.google.com")) return r.akhir;

    // Cara 2: baca halaman pembungkusnya, cari tautan keluar
    if (r.isi) {
        const m = r.isi.match(/href="(https?:\/\/(?!news\.google\.com)[^"]+)"/i)
            || r.isi.match(/data-n-au="([^"]+)"/i);
        if (m) return m[1];
    }
    return tautanGoogle;
}

(async () => {
    console.log(`\n  ═══ UJI BERITA PANJANG DARI GOOGLE NEWS ═══\n`);

    // Ambil beberapa berita ML/MPL terbaru
    const kata = ["MPL Indonesia", "Mobile Legends", "esports Indonesia", "MOONTON"];
    const kandidat = [];

    for (const q of kata) {
        const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=id&gl=ID&ceid=ID:id`;
        const r = await ambil(url);
        if (r.status !== 200 || !r.isi) continue;

        const item = r.isi.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
        for (const it of item.slice(0, 4)) {
            const j = it.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
            const l = it.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
            const s = it.match(/<source[^>]*>([\s\S]*?)<\/source>/i);
            if (j && l) kandidat.push({
                judul: j[1].replace(/<[^>]+>/g, "").trim(),
                tautan: l[1].trim(),
                media: s ? s[1].replace(/<[^>]+>/g, "").trim() : ""
            });
        }
    }

    console.log(`  kandidat: ${kandidat.length}\n`);

    const hasil = [];
    let no = 0;

    for (const k of kandidat.slice(0, 10)) {
        no++;
        console.log(`  ── ${no}. ${k.judul.slice(0, 66)}`);
        console.log(`     media: ${k.media}`);

        const tautanAsli = await bukaTautanAsli(k.tautan);
        console.log(`     tautan: ${tautanAsli.slice(0, 76)}`);

        try {
            const isi = await libIsi.ambilIsiPenuh(tautanAsli);

            if (isi && isi.paragraf && isi.paragraf.length > 0) {
                const panjang = isi.paragraf.join(" ").length;
                const judul = isi.judul || k.judul;
                console.log(`     ✅ ISI: ${panjang} karakter, ${isi.paragraf.length} paragraf`);
                console.log(`        "${String(isi.paragraf[0]).slice(0, 88)}..."`);
                hasil.push({ ...k, tautanAsli, panjang, paragraf: isi.paragraf.length, isi: isi.paragraf });
            } else {
                console.log(`     ⚠️  isi tidak terbaca`);
            }
        } catch (e) {
            console.log(`     ❌ ${e.message.slice(0, 60)}`);
        }
        console.log("");

        await new Promise((r) => setTimeout(r, 1500));
    }

    // Ringkasan
    console.log(`  ═══ RINGKASAN ═══`);
    console.log(`     dicoba          : ${no}`);
    console.log(`     isi terbaca     : ${hasil.length}`);
    if (hasil.length) {
        const rata = Math.round(hasil.reduce((s, h) => s + h.panjang, 0) / hasil.length);
        const maks = Math.max(...hasil.map((h) => h.panjang));
        console.log(`     rata-rata isi   : ${rata} karakter`);
        console.log(`     terpanjang      : ${maks} karakter`);
        console.log(`\n     berita dengan isi >= 3000 karakter:`);
        hasil.filter((h) => h.panjang >= 3000).forEach((h) =>
            console.log(`       ${String(h.panjang).padStart(6)}  ${h.media.padEnd(18)} ${h.judul.slice(0, 44)}`));
    }

    fs.writeFileSync(__dirname + "/uji-berita-panjang.json", JSON.stringify(hasil, null, 2), "utf8");
    console.log(`\n     disimpan: tmp/uji-berita-panjang.json\n`);
})().catch((e) => console.log("  ❌ " + e.message));
