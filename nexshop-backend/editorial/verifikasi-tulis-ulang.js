/*
  VERIFIKASI HASIL TULIS ULANG
  ═══════════════════════════════════════════════════════════════════════

  KENAPA ADA
    Setelah berita ditulis ulang, harus DIBUKTIKAN bahwa kemiripannya
    dengan artikel sumber benar-benar turun -- bukan hanya diklaim. Skrip
    ini mengukur ulang berita yang sudah ditulis ulang, memakai ukuran yang
    sama seperti waktu pertama kali diperiksa (n-gram 8 kata).

  PEMAKAIAN (di server)
    node editorial/verifikasi-tulis-ulang.js
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const sb = require("../config/db");

function ambil(url, timeout = 25000) {
    return new Promise((s, g) => {
        const req = https.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
                Accept: "text/html,application/json"
            },
            timeout
        }, (r) => {
            if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) {
                r.resume();
                const next = r.headers.location.startsWith("http") ? r.headers.location : new URL(r.headers.location, url).href;
                return ambil(next, timeout).then(s).catch(g);
            }
            if (r.statusCode !== 200) { r.resume(); return g(new Error("HTTP " + r.statusCode)); }
            let d = "";
            r.setEncoding("utf8");
            r.on("data", (c) => { d += c; });
            r.on("end", () => s(d));
        });
        req.on("error", g);
        req.on("timeout", () => { req.destroy(); g(new Error("timeout")); });
    });
}

function teksBersih(html) {
    return String(html || "")
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&#8217;|&rsquo;|&#8216;|&lsquo;/g, "'")
        .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
        .replace(/&nbsp;|&amp;|&lt;|&gt;|&quot;|&#0?39;/g, " ")
        .replace(/&#(\d+);/g, " ")
        .replace(/[^a-zA-Z0-9\u00C0-\u024F\s]/g, " ")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
}

function ngram(kata, n) {
    const set = new Set();
    for (let i = 0; i + n <= kata.length; i += 1) set.add(kata.slice(i, i + n).join(" "));
    return set;
}

async function isiSumber(url) {
    try {
        const u = new URL(url);
        const potongan = u.pathname.split("/").filter(Boolean);
        const slug = potongan[potongan.length - 1] || "";
        if (slug) {
            try {
                const j = JSON.parse(await ambil(`${u.origin}/wp-json/wp/v2/posts?slug=${encodeURIComponent(slug)}&_fields=content`));
                if (Array.isArray(j) && j[0] && j[0].content) return teksBersih(j[0].content.rendered);
            } catch (_) {}
        }
    } catch (_) {}
    const html = await ambil(url);
    const isi = html.match(/<article[\s\S]*?<\/article>/i) || html.match(/<main[\s\S]*?<\/main>/i) || [html];
    return teksBersih(isi[0]);
}

(async () => {
    // Kumpulkan id yang sudah ditulis ulang dari berkas hasil
    const ids = [];
    for (const f of fs.readdirSync(__dirname)) {
        if (!/^(rw2-hasil-\d+|tulis-ulang-selesai)\.json$/.test(f)) continue;
        try {
            const d = JSON.parse(fs.readFileSync(path.join(__dirname, f), "utf8"));
            if (Array.isArray(d)) d.forEach((x) => { if (x && x.id) ids.push(Number(x.id)); });
        } catch (_) {}
    }
    const unik = [...new Set(ids)];
    console.log(`\n  ═══ VERIFIKASI TULIS ULANG (${unik.length} berita) ═══\n`);

    const sebelum = JSON.parse(fs.readFileSync(path.resolve(__dirname, "hasil-kemiripan.json"), "utf8"));
    const petaLama = new Map(sebelum.hasil.map((x) => [x.id, x.persen]));

    let naik = 0, turun = 0, gagal = 0;
    const hasil = [];

    for (const id of unik) {
        const { data } = await sb.from("news_articles").select("title,content,image_source_url,word_count").eq("id", id).limit(1);
        const a = (data || [])[0];
        if (!a || !a.image_source_url) { gagal += 1; continue; }

        try {
            const sumber = await isiSumber(a.image_source_url);
            const kita = teksBersih(a.content);
            const kKita = kita.split(" ").filter(Boolean);
            const kSumber = sumber.split(" ").filter(Boolean);
            if (kSumber.length < 60 || !kKita.length) { gagal += 1; continue; }

            const nKita = ngram(kKita, 8);
            const nSumber = ngram(kSumber, 8);
            let sama = 0;
            for (const g of nKita) if (nSumber.has(g)) sama += 1;
            const persen = (sama / nKita.size) * 100;

            const lama = petaLama.get(id);
            if (lama !== undefined) {
                if (persen < lama) turun += 1; else naik += 1;
                hasil.push({ id, lama, baru: Number(persen.toFixed(1)), kata: a.word_count });
            }
        } catch (_) { gagal += 1; }
        await new Promise((r) => setTimeout(r, 200));
    }

    const baru = hasil.map((x) => x.baru);
    const aman = hasil.filter((x) => x.baru < 8).length;
    const sedang = hasil.filter((x) => x.baru >= 8 && x.baru < 20).length;
    const masih = hasil.filter((x) => x.baru >= 20).length;

    console.log("  ═══ HASIL ═══");
    console.log(`    diperiksa         : ${hasil.length}`);
    console.log(`    rata-rata SEKARANG: ${(baru.reduce((a, b) => a + b, 0) / (baru.length || 1)).toFixed(1)}%`);
    console.log(`    rata-rata SEBELUM : ${(hasil.reduce((a, b) => a + b.lama, 0) / (hasil.length || 1)).toFixed(1)}%`);
    console.log(`    turun             : ${turun} berita`);
    console.log(`    masih >=8%        : ${sedang} · masih >=20%: ${masih}`);
    console.log(`    aman (<8%)        : ${aman}`);
    console.log(`    gagal diukur      : ${gagal}`);

    if (masih) {
        console.log("\n  yang masih perlu ditulis ulang lagi:");
        hasil.filter((x) => x.baru >= 20).sort((a, b) => b.baru - a.baru).slice(0, 8)
            .forEach((x) => console.log(`    [${x.id}] ${x.lama}% -> ${x.baru}% (${x.kata} kata)`));
    }
    console.log("");

    fs.writeFileSync(path.resolve(__dirname, "verifikasi-tulis-ulang.json"), JSON.stringify({ dibuat: new Date().toISOString(), hasil }, null, 2));
})().catch((e) => console.log("  ❌ " + e.message));
