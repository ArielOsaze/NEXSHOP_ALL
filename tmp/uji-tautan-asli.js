/*
  CARI TAUTAN ASLI DI DALAM DESCRIPTION GOOGLE NEWS
  ═══════════════════════════════════════════════════════════════════════

  Tiga cara sebelumnya gagal:
    - urai base64 protobuf  -> kode baru tidak menyimpan URL
    - ikuti pengalihan HTTP -> berputar di news.google.com
    - API batchexecute      -> dijawab 400

  Cara keempat: elemen <description> pada Google News RSS biasanya memuat
  HTML kecil yang berisi TAUTAN ASLINYA, seperti:

    <description>&lt;a href="https://www.detik.com/..."&gt;Judul&lt;/a&gt;
    &nbsp;&nbsp;&lt;font color="#6f6f6f"&gt;detikInet&lt;/font&gt;</description>

  Kalau ini benar, tautan asli bisa didapat tanpa membuka Google sama
  sekali. Skrip ini menguji langsung pada RSS sungguhan, lalu mencoba
  mengambil ISI PENUH dari tautan yang didapat.

  ARAHAN PEMILIK TOKO:
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang"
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

/** Urai satu item Google News menjadi {judul, media, tautanAsli}. */
function uraiItem(it) {
    const j = it.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
    const d = it.match(/<description[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i);
    const t = it.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i);

    const judul = j ? j[1].replace(/<[^>]+>/g, "").trim() : "";

    // Description berisi HTML yang di-escape. Kembalikan dulu jadi HTML,
    // lalu cari tautan keluarnya.
    let tautanAsli = null;
    let media = "";

    if (d) {
        let html = d[1]
            .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
            .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
            .replace(/&amp;/g, "&");

        // Tautan asli = tautan yang BUKAN news.google.com
        const semuaTautan = [...html.matchAll(/href="([^"]+)"/gi)].map((m) => m[1]);
        tautanAsli = semuaTautan.find((u) => !u.includes("news.google.com")) || null;

        // Nama media biasanya ada di dalam <font>
        const f = html.match(/<font[^>]*>([\s\S]*?)<\/font>/i);
        if (f) media = f[1].replace(/<[^>]+>/g, "").trim();
    }

    return {
        judul,
        media,
        tautanAsli,
        tanggal: t ? t[1].trim() : ""
    };
}

(async () => {
    console.log(`\n  ═══ UJI: TAUTAN ASLI DARI DESCRIPTION ═══\n`);

    const kata = ["MPL Indonesia", "Mobile Legends", "MOONTON", "esports Indonesia"];
    const semua = [];

    for (const q of kata) {
        const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=id&gl=ID&ceid=ID:id`;
        const r = await ambil(url);
        if (r.status !== 200 || !r.isi) { console.log(`  ❌ ${q}: ${r.status || r.error}`); continue; }

        const item = r.isi.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
        let dapat = 0;
        for (const it of item) {
            const u = uraiItem(it);
            if (u.judul && u.tautanAsli) { semua.push({ ...u, pencarian: q }); dapat++; }
        }
        console.log(`  ✅ ${q.padEnd(24)} ${String(item.length).padStart(3)} item, ${dapat} punya tautan asli`);
    }

    console.log(`\n  total dengan tautan asli: ${semua.length}`);

    if (semua.length === 0) {
        console.log(`\n  ⚠️  Description tidak memuat tautan asli. Sumber harus diganti.`);
        return;
    }

    // Sebaran media
    const media = {};
    semua.forEach((s) => { if (s.media) media[s.media] = (media[s.media] || 0) + 1; });
    console.log(`\n  media terbanyak:`);
    Object.entries(media).sort((a, b) => b[1] - a[1]).slice(0, 10).forEach(([m, n]) =>
        console.log(`    ${String(n).padStart(3)}  ${m}`));

    // ── UJI AMBIL ISI PENUH ──
    console.log(`\n  ═══ UJI AMBIL ISI PENUH (8 tautan) ═══\n`);

    const hasil = [];
    for (const s of semua.slice(0, 8)) {
        console.log(`  ── ${s.judul.slice(0, 62)}`);
        console.log(`     media  : ${s.media}`);
        console.log(`     tautan : ${s.tautanAsli.slice(0, 80)}`);

        try {
            const isi = await libIsi.ambilIsiPenuh(s.tautanAsli);
            if (isi && isi.paragraf && isi.paragraf.length > 0) {
                const panjang = isi.paragraf.join(" ").length;
                console.log(`     ✅ ISI: ${panjang} karakter, ${isi.paragraf.length} paragraf`);
                console.log(`        "${String(isi.paragraf[0]).slice(0, 84)}..."`);
                hasil.push({ ...s, panjang, paragraf: isi.paragraf.length });
            } else {
                console.log(`     ⚠️  isi tidak terbaca`);
            }
        } catch (e) {
            console.log(`     ❌ ${e.message.slice(0, 58)}`);
        }
        console.log("");
        await new Promise((r) => setTimeout(r, 1200));
    }

    console.log(`  ═══ RINGKASAN ═══`);
    console.log(`     tautan asli didapat : ${semua.length}`);
    console.log(`     isi penuh terbaca   : ${hasil.length} dari 8 dicoba`);
    if (hasil.length) {
        const rata = Math.round(hasil.reduce((s, h) => s + h.panjang, 0) / hasil.length);
        console.log(`     rata-rata panjang   : ${rata} karakter`);
        console.log(`     terpanjang          : ${Math.max(...hasil.map((h) => h.panjang))} karakter`);
    }

    fs.writeFileSync(__dirname + "/uji-tautan-asli.json", JSON.stringify({ semua, hasil }, null, 2), "utf8");
    console.log(`\n     disimpan: tmp/uji-tautan-asli.json\n`);
})().catch((e) => console.log("  ❌ " + e.message));
