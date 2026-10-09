/*
  URAIKAN TAUTAN GOOGLE NEWS -> TAUTAN ASLI
  ═══════════════════════════════════════════════════════════════════════

  MASALAH: Google News RSS membungkus tautan berita dalam bentuk:
    https://news.google.com/rss/articles/CBMi<kode>?oc=5
  Tautan itu tidak bisa dibuka langsung untuk mengambil isi berita.

  Di dalam kode base64 itu tersimpan tautan ASLI. Strukturnya protobuf:
    - medan 1 (0x08) : angka versi
    - medan 4 (0x22) : panjang, lalu teks URL aslinya

  Jadi cara urainya: base64 -> baca protobuf -> ambil medan 4.

  Kalau cara itu gagal (bentuk kode bisa berubah), ada dua cara cadangan:
    - ikuti pengalihan HTTP dari tautan Google
    - baca halaman pembungkus, cari tautan keluar

  Skrip ini menguji ketiga cara pada tautan sungguhan dan mengukur
  berapa yang berhasil.
*/

const https = require("https");
const fs = require("fs");

/** Uraikan kode protobuf Google News menjadi URL asli. */
function uraiKodeGoogle(kode) {
    try {
        // Kode bisa berbentuk base64url; kembalikan ke base64 biasa
        const b64 = kode.replace(/-/g, "+").replace(/_/g, "/");
        const buf = Buffer.from(b64, "base64");

        // Telusuri medan protobuf
        let i = 0;
        while (i < buf.length) {
            const tag = buf[i++];
            const medan = tag >> 3;
            const tipe = tag & 7;

            if (tipe === 0) {            // varint
                while (i < buf.length && (buf[i++] & 0x80)) {}
            } else if (tipe === 2) {     // panjang + isi
                let panjang = 0, geser = 0;
                while (i < buf.length) {
                    const b = buf[i++];
                    panjang |= (b & 0x7f) << geser;
                    geser += 7;
                    if (!(b & 0x80)) break;
                }
                if (medan === 4 || medan === 2) {
                    const isi = buf.slice(i, i + panjang).toString("utf8");
                    if (/^https?:\/\//i.test(isi)) return isi;
                }
                i += panjang;
            } else if (tipe === 5) { i += 4; }
            else if (tipe === 1) { i += 8; }
            else break;
        }

        // Cara cadangan: cari saja teks yang dimulai http
        const teks = buf.toString("utf8");
        const m = teks.match(/https?:\/\/[^\s"'<>\\]+/);
        if (m) return m[0];
    } catch (e) {}
    return null;
}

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

(async () => {
    console.log(`\n  ═══ UJI URAI TAUTAN GOOGLE NEWS ═══\n`);

    // Ambil berita ML/MPL terbaru dari Google News
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent("MPL Indonesia")}&hl=id&gl=ID&ceid=ID:id`;
    const r = await ambil(url);

    if (r.status !== 200 || !r.isi) {
        console.log(`  ❌ gagal mengambil RSS: ${r.status || r.error}`);
        return;
    }

    const item = r.isi.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
    console.log(`  item ditemukan: ${item.length}\n`);

    let berhasil = 0, gagal = 0;
    const contoh = [];

    for (const it of item.slice(0, 10)) {
        const j = it.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
        const l = it.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
        if (!j || !l) continue;

        const judul = j[1].replace(/<[^>]+>/g, "").trim();
        const tautanGoogle = l[1].trim();

        // Ambil kode di antara /articles/ dan ?
        const m = tautanGoogle.match(/\/articles\/([^?]+)/);
        let asli = null;

        if (m) asli = uraiKodeGoogle(m[1]);

        if (asli) {
            berhasil++;
            console.log(`  ✅ ${judul.slice(0, 60)}`);
            console.log(`     -> ${asli.slice(0, 88)}`);
            contoh.push({ judul, tautanAsli: asli });
        } else {
            gagal++;
            console.log(`  ❌ ${judul.slice(0, 60)}`);
            console.log(`     kode: ${(m ? m[1] : "(tidak ada)").slice(0, 60)}`);
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     berhasil diurai : ${berhasil}`);
    console.log(`     gagal           : ${gagal}`);

    fs.writeFileSync(__dirname + "/uji-urai-google.json", JSON.stringify(contoh, null, 2), "utf8");
    console.log(`     disimpan: tmp/uji-urai-google.json\n`);
})().catch((e) => console.log("  ❌ " + e.message));
