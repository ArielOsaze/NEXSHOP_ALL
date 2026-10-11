/*
  UJI SEMUA SLUG: APAKAH SEMUA BERITA BISA DIBUKA?
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "kok di berita banyak yg kek gini"  (gambar "Artikel Tidak Ditemukan")

  TUJUAN:
    Memastikan TIDAK ADA SATU pun berita yang menampilkan
    "Artikel Tidak Ditemukan" saat dibuka. Bukan cuma sampel -- SEMUA
    slug diuji satu per satu lewat API yang sama dipakai halaman artikel.

  PEMAKAIAN
    node uji-semua-slug.js
*/

const https = require("https");
const L = require("./lib-berita.js");

function cekApi(slug) {
    return new Promise((selesai) => {
        const url = `https://nexshop.cloud/api/news/articles/${encodeURIComponent(slug)}`;
        const req = https.get(url, {
            headers: { "User-Agent": "NexShop-Check/1.0" },
            timeout: 20000
        }, (res) => {
            let d = "";
            res.setEncoding("utf8");
            res.on("data", (c) => { d += c; });
            res.on("end", () => {
                try {
                    const j = JSON.parse(d);
                    selesai({ kode: res.statusCode, sukses: !!j.success, pesan: j.message || "" });
                } catch (e) {
                    selesai({ kode: res.statusCode, sukses: false, pesan: "bukan JSON" });
                }
            });
        });
        req.on("error", (e) => selesai({ kode: 0, sukses: false, pesan: e.message.slice(0, 30) }));
        req.on("timeout", () => { req.destroy(); selesai({ kode: 0, sukses: false, pesan: "timeout" }); });
    });
}

(async () => {
    console.log(`\n  ═══ UJI SEMUA SLUG BERITA ═══\n`);

    const sb = L.db();
    const { data: a } = await sb.from("news_articles").select("id,title,slug").order("id");
    console.log(`  total berita: ${(a || []).length}\n`);

    const gagal = [];
    let sukses = 0;

    // PELAJARAN DARI PERCOBAAN PERTAMA: server menjawab HTTP 429 "Terlalu
    // banyak permintaan" kalau 5 permintaan sekaligus. Itu BUKAN tanda
    // berita rusak -- itu penjaga laju server. Sekarang 2 permintaan
    // sekaligus + jeda, dan kalau kena 429 maka TUNGGU & COBA ULANG.
    const PARALEL = 2;
    const jeda = (ms) => new Promise((r) => setTimeout(r, ms));

    for (let i = 0; i < (a || []).length; i += PARALEL) {
        const kelompok = a.slice(i, i + PARALEL);
        const hasil = await Promise.all(kelompok.map((x) => cekApi(x.slug)));

        for (let k = 0; k < kelompok.length; k++) {
            const x = kelompok[k];
            let h = hasil[k];

            // Kena rate limit? Tunggu & coba ulang (maks 4x)
            let coba = 0;
            while (h.kode === 429 && coba < 4) {
                coba++;
                await jeda(3000 * coba);
                h = await cekApi(x.slug);
            }

            if (h.sukses) {
                sukses++;
            } else {
                gagal.push({ id: x.id, judul: x.title, slug: x.slug, pesan: h.pesan, kode: h.kode });
            }
        }

        await jeda(400);

        if ((i + PARALEL) % 40 === 0) {
            console.log(`  ... ${Math.min(i + PARALEL, a.length)}/${a.length} diuji | OK ${sukses} | gagal ${gagal.length}`);
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`    BISA DIBUKA : ${sukses}`);
    console.log(`    TIDAK BISA  : ${gagal.length}  ${gagal.length === 0 ? "✅" : "❌"}\n`);

    if (gagal.length) {
        console.log(`  ── yang tidak bisa dibuka ──`);
        gagal.slice(0, 30).forEach((g) => {
            console.log(`    [${g.id}] ${String(g.judul || "").slice(0, 48)}`);
            console.log(`         slug  : ${g.slug}`);
            console.log(`         pesan : ${g.pesan} (HTTP ${g.kode})`);
        });
        if (gagal.length > 30) console.log(`    ... dan ${gagal.length - 30} lagi`);
    }
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
