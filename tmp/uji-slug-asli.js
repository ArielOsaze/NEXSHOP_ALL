/*
  UJI HALAMAN ARTIKEL PAKAI SLUG ASLI DARI BASIS DATA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "kok di berita banyak yg kek gini"  (gambar "Artikel Tidak Ditemukan")

  PELAJARAN DARI UJI SEBELUMNYA:
    Uji pertama menghasilkan 5 "gagal" -- TAPI itu SALAHKU SENDIRI:
    aku menulis daftar slug dari ingatan, padahal slug aslinya DIPOTONG
    80 karakter oleh slugDari(). Slug yang aku tulis (versi panjang) memang
    tidak ada di basis data, jadi wajar "tidak ditemukan".

    ATURAN: daftar uji WAJIB diambil dari basis data, bukan ditulis manual.

  UJI INI:
    Membaca tmp/slug-baru.json (120 slug asli dari basis data), lalu membuka
    SETIAP halaman artikelnya dengan browser sungguhan dan memastikan
    TIDAK muncul "Artikel Tidak Ditemukan".

  PEMAKAIAN
    node tmp/uji-slug-asli.js
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");
const path = require("path");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BERKAS = path.resolve(__dirname, "slug-baru.json");

(async () => {
    console.log(`\n  ═══ UJI HALAMAN ARTIKEL (slug asli dari basis data) ═══\n`);

    const daftar = JSON.parse(fs.readFileSync(BERKAS, "utf8"));
    console.log(`  slug yang diuji: ${daftar.length}\n`);

    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--hide-scrollbars", "--disable-http-cache"]
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    await page.setCacheEnabled(false);

    let ok = 0, gagal = 0;
    const gagalDaftar = [];

    for (let i = 0; i < daftar.length; i++) {
        const x = daftar[i];

        try {
            await page.goto(`https://nexshop.cloud/berita/${x.slug}`, { waitUntil: "domcontentloaded", timeout: 40000 });
            await new Promise((r) => setTimeout(r, 1800));

            const h = await page.evaluate(() => {
                const t = document.body.innerText || "";
                const tidakAda = /Artikel Tidak Ditemukan|mungkin sudah dihapus|belum dipublikasikan/i.test(t);
                const judul = (document.querySelector("h1") || {}).innerText || "";
                const paragraf = document.querySelectorAll("article p, .article-body p, .artikel-isi p, main p").length;
                return { tidakAda, judul: judul.slice(0, 58), paragraf };
            });

            if (h.tidakAda || !h.judul) {
                gagal++;
                gagalDaftar.push({ id: x.id, slug: x.slug, sebab: h.tidakAda ? "ARTIKEL TIDAK DITEMUKAN" : "halaman kosong" });
                console.log(`  ❌ [${x.id}] ${x.slug.slice(0, 60)}`);
                console.log(`       ${h.tidakAda ? "ARTIKEL TIDAK DITEMUKAN" : "halaman kosong"}`);
            } else {
                ok++;
                if ((ok + gagal) % 10 === 0) {
                    console.log(`  ... ${ok + gagal}/${daftar.length} | OK ${ok} | gagal ${gagal}`);
                }
            }
        } catch (e) {
            gagal++;
            gagalDaftar.push({ id: x.id, slug: x.slug, sebab: e.message.slice(0, 40) });
            console.log(`  ❌ [${x.id}] ${x.slug.slice(0, 60)} -- ${e.message.slice(0, 44)}`);
        }
    }

    await browser.close();

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`    BISA DIBUKA : ${ok}/${daftar.length}`);
    console.log(`    GAGAL       : ${gagal}  ${gagal === 0 ? "✅" : "❌"}\n`);

    if (gagalDaftar.length) {
        console.log(`  ── yang gagal ──`);
        gagalDaftar.forEach((g) => console.log(`    [${g.id}] ${g.slug} -- ${g.sebab}`));
        console.log("");
    }
})().catch((e) => console.log("  ❌ " + e.message));
