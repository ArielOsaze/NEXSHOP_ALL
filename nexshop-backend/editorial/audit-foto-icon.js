/*
  AUDIT FOTO TIDAK MUNCUL + JUDUL PAKAI ICON
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "dan ini aku nemuoin banyak yg ga muncul fotonya benerin"
    "kemudian berita dan judul berita gabole pake icon"

  DUA MASALAH YANG DIPERIKSA:

  1. FOTO TIDAK MUNCUL
     Diukur dari DATA, bukan dugaan. Untuk setiap foto diperiksa:
       - apakah URL-nya bisa dibuka (HTTP 200, jenis gambar)
       - apakah ukurannya masuk akal
       - apakah domainnya diizinkan CSP
     Foto yang gagal akan dilaporkan dengan sebabnya.

  2. JUDUL PAKAI ICON / EMOJI
     Emoji dan simbol di judul terlihat tidak profesional dan berasal dari
     media sosial, bukan dari berita. Diperiksa dan dibersihkan.
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const lib = require("./lib-berita.js");

/** Periksa apakah URL foto bisa dibuka. */
function periksaUrl(url, timeoutMs = 15000) {
    return new Promise((resolve) => {
        if (!url) return resolve({ ok: false, sebab: "URL kosong" });

        let u;
        try { u = new URL(url); } catch (e) { return resolve({ ok: false, sebab: "URL tidak sah" }); }

        const req = https.request({
            hostname: u.hostname, path: u.pathname + u.search, method: "HEAD",
            headers: { "User-Agent": "Mozilla/5.0 (NexShopEditorial/1.0)" },
            timeout: timeoutMs
        }, (res) => {
            const tipe = res.headers["content-type"] || "";
            const panjang = Number(res.headers["content-length"] || 0);
            res.resume();

            if (res.statusCode !== 200) return resolve({ ok: false, sebab: `HTTP ${res.statusCode}` });
            if (!tipe.startsWith("image/")) return resolve({ ok: false, sebab: `bukan gambar (${tipe.slice(0, 30)})` });
            if (panjang && panjang < 1500) return resolve({ ok: false, sebab: `terlalu kecil (${panjang} byte)` });

            resolve({ ok: true, tipe, panjang });
        });
        req.on("error", (e) => resolve({ ok: false, sebab: e.message.slice(0, 40) }));
        req.on("timeout", () => { req.destroy(); resolve({ ok: false, sebab: "timeout" }); });
        req.end();
    });
}

// Domain yang diizinkan CSP untuk gambar
const DOMAIN_IZIN = [
    "thumb.wikimedia.org", "upload.wikimedia.org", "commons.wikimedia.org",
    "api.qrserver.com", "img.icons8.com", "cdn.aplikasikreasi.id",
    "i0.wp.com", "api.duniagames.co.id", "static.promediateknologi.id",
    "asset.kompas.com", "awsimages.detik.net.id", "lh3.googleusercontent.com",
    "lh4.googleusercontent.com", "lh5.googleusercontent.com", "lh6.googleusercontent.com"
];

// Emoji & simbol yang tidak boleh ada di judul berita
const POLA_ICON = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}\u{FE0F}\u{1F000}-\u{1F2FF}]/gu;

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ AUDIT FOTO + ICON ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,image_url,image_credit")
        .order("id");

    console.log(`  berita diperiksa: ${(semua || []).length}\n`);

    // ══ 1. JUDUL PAKAI ICON ══
    const berIcon = (semua || []).filter((b) => POLA_ICON.test(b.title));

    console.log(`  ── 1. JUDUL PAKAI ICON/EMOJI ──`);
    console.log(`     ditemukan: ${berIcon.length}\n`);

    for (const b of berIcon) {
        const bersih = b.title.replace(POLA_ICON, "").replace(/\s{2,}/g, " ").trim();
        console.log(`     [${b.id}] ${b.title.slice(0, 62)}`);
        console.log(`         -> ${bersih.slice(0, 62)}`);

        const { error } = await sb.from("news_articles").update({ title: bersih }).eq("id", b.id);
        if (error) console.log(`         ❌ ${error.message.slice(0, 40)}`);
    }
    console.log("");

    // ══ 2. FOTO TIDAK MUNCUL ══
    console.log(`  ── 2. FOTO TIDAK MUNCUL ──\n`);

    const denganFoto = (semua || []).filter((b) => b.image_url);
    console.log(`     berita berfoto: ${denganFoto.length}`);
    console.log(`     memeriksa setiap URL... (ini butuh waktu)\n`);

    let ok = 0, gagal = 0, domainSalah = 0;
    const rusak = [];

    for (const b of denganFoto) {
        // Periksa domain dulu
        let host = "";
        try { host = new URL(b.image_url).hostname; } catch (e) {}

        if (host && !DOMAIN_IZIN.includes(host)) {
            domainSalah++;
            rusak.push({ id: b.id, title: b.title, url: b.image_url, sebab: `domain tidak diizinkan CSP: ${host}` });
            continue;
        }

        const r = await periksaUrl(b.image_url);
        if (r.ok) {
            ok++;
        } else {
            gagal++;
            rusak.push({ id: b.id, title: b.title, url: b.image_url, sebab: r.sebab });
        }

        if ((ok + gagal + domainSalah) % 50 === 0) {
            console.log(`     ... ${ok} ok, ${gagal + domainSalah} bermasalah`);
        }
    }

    console.log(`\n     ✅ termuat   : ${ok}`);
    console.log(`     ❌ gagal     : ${gagal}`);
    console.log(`     ❌ domain    : ${domainSalah}`);

    if (rusak.length) {
        console.log(`\n  ═══ FOTO BERMASALAH (${rusak.length}) — 25 contoh ═══`);
        rusak.slice(0, 25).forEach((r) => {
            console.log(`     [${r.id}] ${r.sebab}`);
            console.log(`         ${r.title.slice(0, 52)}`);
            console.log(`         ${r.url.slice(0, 78)}`);
        });
    }

    // Simpan daftar untuk perbaikan
    fs.writeFileSync(path.join(__dirname, "foto-bermasalah.json"),
        JSON.stringify({ dibuat: new Date().toISOString(), rusak }, null, 2), "utf8");

    console.log(`\n     disimpan: foto-bermasalah.json\n`);
})().catch((e) => console.log("  ❌ " + e.message));
