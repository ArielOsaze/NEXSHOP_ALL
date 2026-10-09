/*
  CARA MEMBUKA TAUTAN GOOGLE NEWS (UJI BEBERAPA CARA)
  ═══════════════════════════════════════════════════════════════════════

  Kode tautan Google News yang baru (CBMi...) TIDAK lagi menyimpan URL
  asli di dalam base64. Jadi cara urai protobuf tidak bekerja.

  Skrip ini menguji cara-cara lain secara langsung, supaya keputusan
  diambil dari bukti, bukan dugaan:

    CARA A: ikuti pengalihan HTTP dari tautan Google
    CARA B: panggil API batchexecute milik Google News
    CARA C: buka versi /articles/ (tanpa /rss/)

  Kalau salah satu bekerja, berita dari Google News bisa dipakai. Kalau
  tidak, sumbernya diganti dengan RSS langsung media (yang tautannya asli).
*/

const https = require("https");

function permintaan(url, { metode = "GET", headers = {}, body = null, timeout = 20000 } = {}) {
    return new Promise((resolve) => {
        const u = new URL(url);
        const req = https.request({
            hostname: u.hostname,
            path: u.pathname + u.search,
            method: metode,
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
                "Accept-Language": "id-ID,id;q=0.9,en;q=0.8",
                ...headers
            },
            timeout
        }, (res) => {
            let d = "";
            res.on("data", (c) => { d += c; });
            res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, isi: d }));
        });
        req.on("error", (e) => resolve({ status: 0, error: e.message }));
        req.on("timeout", () => { req.destroy(); resolve({ status: 0, error: "timeout" }); });
        if (body) req.write(body);
        req.end();
    });
}

(async () => {
    console.log(`\n  ═══ UJI CARA MEMBUKA TAUTAN GOOGLE NEWS ═══\n`);

    // Ambil satu tautan sungguhan
    const rss = await permintaan(
        `https://news.google.com/rss/search?q=${encodeURIComponent("MPL Indonesia")}&hl=id&gl=ID&ceid=ID:id`);

    const item = (rss.isi.match(/<item[\s>][\s\S]*?<\/item>/gi) || [])[0];
    if (!item) { console.log("  ❌ tidak ada item"); return; }

    const l = item.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
    const tautan = l[1].trim();
    const kode = (tautan.match(/\/articles\/([^?]+)/) || [])[1];

    console.log(`  tautan : ${tautan.slice(0, 96)}`);
    console.log(`  kode   : ${kode}\n`);

    // ── CARA A: ikuti pengalihan ──
    console.log(`  ── CARA A: ikuti pengalihan ──`);
    const a = await permintaan(tautan);
    console.log(`     status : ${a.status}`);
    console.log(`     lokasi : ${a.headers && a.headers.location ? String(a.headers.location).slice(0, 90) : "(tidak ada)"}`);
    if (a.isi) {
        const m = a.isi.match(/data-n-au="([^"]+)"/i) || a.isi.match(/<a[^>]+href="(https?:\/\/(?!news\.google)[^"]+)"/i);
        console.log(`     tautan di halaman: ${m ? m[1].slice(0, 90) : "(tidak ketemu)"}`);
    }

    // ── CARA B: batchexecute ──
    console.log(`\n  ── CARA B: API batchexecute ──`);
    const isiReq = JSON.stringify([
        ["Fbv4je", JSON.stringify([
            "garturlreq",
            [["X", "X", ["X", "X"], null, null, 1, 1, "ID:id", null, 1, null, null, null, null, null, 0, 1],
                "X", "X", 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0],
            kode, Date.now(), null
        ]), null, "1"]
    ]);

    const b = await permintaan("https://news.google.com/_/DotsSplashUi/data/batchexecute", {
        metode: "POST",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
            "Referer": "https://news.google.com/"
        },
        body: "f.req=" + encodeURIComponent(isiReq)
    });
    console.log(`     status : ${b.status}`);
    if (b.isi) {
        const m = b.isi.match(/"https?:\/\/[^"]+"/);
        console.log(`     hasil  : ${m ? m[0].replace(/\\u003d/g, "=").replace(/\\u0026/g, "&").slice(0, 110) : "(tidak ketemu URL)"}`);
        if (!m) console.log(`     cuplikan: ${b.isi.slice(0, 150).replace(/\n/g, " ")}`);
    }

    // ── CARA C: versi /articles/ tanpa /rss/ ──
    console.log(`\n  ── CARA C: tautan /articles/ ──`);
    const c = await permintaan(`https://news.google.com/articles/${kode}?hl=id&gl=ID&ceid=ID:id`);
    console.log(`     status : ${c.status}`);
    console.log(`     lokasi : ${c.headers && c.headers.location ? String(c.headers.location).slice(0, 90) : "(tidak ada)"}`);
    if (c.isi) {
        const m = c.isi.match(/data-n-au="([^"]+)"/i);
        console.log(`     tautan di halaman: ${m ? m[1].slice(0, 90) : "(tidak ketemu)"}`);
    }

    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
