/*
  CARI SUMBER BERITA MPL LAIN YANG REST API-NYA TERBUKA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "tambah 100 berita original tentang mpl khususnya match rrq onic dan
     match lainnya judul click bait"

  STATUS:
    Revival TV REST API sudah memberi 56 artikel MPL/MLBB (25 tersimpan).
    Untuk mencapai 100, perlu sumber tambahan.

  YANG DIUJI DI SINI:
    Situs WordPress lain yang mungkin REST API-nya terbuka. Yang terbuka
    akan memberi judul + gambar + isi SEKALIGUS (sangat cepat).

  PEMAKAIAN
    node tmp/cari-api-lain.js
*/

const https = require("https");

const KANDIDAT = [
    ["GGWP.id", "https://ggwp.id"],
    ["Ligagame", "https://ligagame.id"],
    ["Duniaku", "https://duniaku.com"],
    ["Gamerwk", "https://gamerwk.com"],
    ["Gamebrott", "https://gamebrott.com"],
    ["Metagame", "https://metagame.id"],
    ["Kincir", "https://kincir.com"],
    ["Hybrid", "https://hybrid.co.id"],
    ["Esportsnesia", "https://esportsnesia.com"],
    ["Jagatplay", "https://jagatplay.com"],
    ["Revival TV", "https://revivaltv.id"],
    ["Tekno Kompas", "https://tekno.kompas.com"],
    ["Detik Inet", "https://inet.detik.com"],
    ["One Esports ID", "https://www.oneesports.id"],
    ["IDN Times", "https://www.idntimes.com"],
    ["Suara", "https://www.suara.com"],
    ["Kumparan", "https://kumparan.com"],
    ["Tirto", "https://tirto.id"],
    ["Antara", "https://www.antaranews.com"],
    ["CNN Indonesia", "https://www.cnnindonesia.com"]
];

function ambil(url, timeout = 15000) {
    return new Promise((selesai, gagal) => {
        const req = https.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
                "Accept": "application/json, text/html, */*"
            },
            timeout
        }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume(); return ambil(res.headers.location, timeout).then(selesai).catch(gagal);
            }
            let d = "";
            res.setEncoding("utf8");
            res.on("data", (c) => { d += c.slice(0, 400000); });
            res.on("end", () => selesai({ kode: res.statusCode, isi: d, tipe: res.headers["content-type"] || "" }));
        });
        req.on("error", gagal);
        req.on("timeout", () => { req.destroy(); gagal(new Error("timeout")); });
    });
}

(async () => {
    console.log(`\n  ═══ CARI REST API YANG TERBUKA ═══\n`);

    const berhasil = [];

    for (const [nama, dasar] of KANDIDAT) {
        let status = "—";
        let jumlah = 0;
        let punyaGambar = 0;

        try {
            const r = await ambil(`${dasar}/wp-json/wp/v2/posts?per_page=5&_embed`);

            if (r.kode === 200 && r.tipe.includes("json")) {
                let posts;
                try { posts = JSON.parse(r.isi); } catch (e) { posts = null; }

                if (Array.isArray(posts)) {
                    jumlah = posts.length;
                    for (const a of posts) {
                        const m = a._embedded && a._embedded["wp:featuredmedia"] && a._embedded["wp:featuredmedia"][0];
                        if (m && m.source_url) punyaGambar++;
                    }
                    status = punyaGambar > 0 ? "✅ TERBUKA" : "⚠ terbuka (tanpa gambar)";
                    if (punyaGambar > 0) berhasil.push({ nama, dasar, contoh: jumlah, gambar: punyaGambar });
                } else {
                    status = "⚠ bukan JSON";
                }
            } else if (r.kode === 200 && r.isi.includes("wp-json")) {
                status = "⚠ ada wp-json tapi bukan API";
            } else {
                status = `❌ HTTP ${r.kode}`;
            }
        } catch (e) {
            status = `❌ ${e.message.slice(0, 22)}`;
        }

        console.log(`  ${nama.padEnd(18)} ${status.padEnd(26)} artikel:${String(jumlah).padStart(2)} gambar:${punyaGambar}`);
        await new Promise((r) => setTimeout(r, 400));
    }

    console.log(`\n  ═══ YANG TERBUKA & PUNYA GAMBAR: ${berhasil.length} ═══\n`);
    berhasil.forEach((b) => console.log(`    ${b.nama.padEnd(18)} ${b.dasar}`));
})().catch((e) => console.log("  ❌ " + e.message));
