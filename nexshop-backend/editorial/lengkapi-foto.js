/*
  LENGKAPI FOTO BERITA YANG MASIH KOSONG
  ═══════════════════════════════════════════════════════════════════════

  KELUHAN PEMILIK TOKO (verbatim):
    "ada berita tanpa poto thumbnail benerin"

  KENAPA ADA
    46 berita terbit tidak punya gambar (thumbnail-nya kotak kosong saat
    tampil di daftar berita, sidebar, dan indeks). Penyebabnya: waktu berita
    itu disimpan, gambar fiturnya gagal diunduh (sumber lambat / tautan
    gambar kosong) sehingga kolom image_url dibiarkan null.

    Kabar baiknya: SEMUA 46 berita itu masih menyimpan tautan artikel
    sumbernya (image_source_url), jadi gambar fiturnya bisa diambil ulang.

  CARA KERJA
    1. Ambil berita terbit yang image_url-nya kosong
    2. Buka REST API WordPress artikel sumbernya -> ambil gambar fitur
       (jetpack_featured_media_url, kalau kosong pakai endpoint media)
    3. Unduh ke /images/berita-baru-NNN.jpg
    4. Periksa sidik jari (sha1) supaya TIDAK ADA foto kembar, baik dengan
       foto berita lain maupun antar berita yang sedang diperbaiki ini
    5. Tulis image_url + kredit + tautan sumber ke basis data

  PEMAKAIAN (di server)
    node editorial/lengkapi-foto.js uji     # lihat saja
    node editorial/lengkapi-foto.js         # unduh + simpan
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const crypto = require("crypto");
const sb = require("../config/db");

const MODE_UJI = process.argv[2] === "uji";
const FOLDER = path.resolve(__dirname, "..", "..", "nexshop-frontend", "images");

function ambil(url, timeout = 30000) {
    return new Promise((s, g) => {
        const req = https.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
                Accept: "application/json,image/*"
            },
            timeout
        }, (r) => {
            if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) {
                r.resume();
                const next = r.headers.location.startsWith("http") ? r.headers.location : new URL(r.headers.location, url).href;
                return ambil(next, timeout).then(s).catch(g);
            }
            if (r.statusCode !== 200) { r.resume(); return g(new Error("HTTP " + r.statusCode)); }
            const bagian = [];
            r.on("data", (c) => bagian.push(c));
            r.on("end", () => s(Buffer.concat(bagian)));
        });
        req.on("error", g);
        req.on("timeout", () => { req.destroy(); g(new Error("timeout")); });
    });
}

/* Ambil gambar fitur dari artikel sumber.
   TIGA JALAN, dicoba berurutan (banyak portal tidak mengisi semua jalur):
     1. jetpack_featured_media_url  — paling cepat, tapi sering kosong
     2. featured_media -> endpoint /wp/v2/media  — hampir selalu ada
     3. og:image dari halaman artikelnya        — cadangan terakhir
   Sebelumnya hanya jalan 1 dan 3 yang dipakai, padahal jalan 2 inilah yang
   menyelesaikan sebagian besar kasus (gambar ada, tapi Jetpack tidak aktif). */
async function gambarFiturDariSumber(urlArtikel) {
    let u;
    try { u = new URL(urlArtikel); } catch (_) { return null; }

    // Nol: langsung pakai tautannya kalau memang berupa berkas gambar
    if (/\.(jpe?g|png|webp|gif)$/i.test(u.pathname)) return urlArtikel;

    const potongan = u.pathname.split("/").filter(Boolean);
    const slug = potongan[potongan.length - 1] || "";

    if (slug) {
        try {
            const isi = await ambil(`${u.origin}/wp-json/wp/v2/posts?slug=${encodeURIComponent(slug)}&_fields=jetpack_featured_media_url,featured_media`);
            const j = JSON.parse(isi.toString("utf8"));
            if (Array.isArray(j) && j[0]) {
                // Jalan 1
                if (j[0].jetpack_featured_media_url) return j[0].jetpack_featured_media_url;

                // Jalan 2
                if (j[0].featured_media) {
                    try {
                        const m = JSON.parse((await ambil(`${u.origin}/wp-json/wp/v2/media/${j[0].featured_media}?_fields=source_url,media_details`)).toString("utf8"));
                        if (m.media_details && m.media_details.sizes) {
                            const pilih = m.media_details.sizes.large
                                || m.media_details.sizes.full
                                || m.media_details.sizes.medium_large;
                            if (pilih && pilih.source_url) return pilih.source_url;
                        }
                        if (m.source_url) return m.source_url;
                    } catch (_) {}
                }
            }
        } catch (_) {}
    }

    // Jalan 3
    try {
        const html = (await ambil(urlArtikel)).toString("utf8").slice(0, 500000);
        const cocok = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)
            || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i)
            || html.match(/"(?:thumbnailUrl|image)":\s*"([^"]+\.(?:jpe?g|png|webp))"/i);
        if (cocok && cocok[1]) return cocok[1];
    } catch (_) {}

    return null;
}

function sha1DariBuffer(buf) {
    return crypto.createHash("sha1").update(buf).digest("hex");
}

function sidikGambarLama() {
    const set = new Map();
    if (!fs.existsSync(FOLDER)) return set;
    for (const f of fs.readdirSync(FOLDER)) {
        if (!/\.(jpe?g|png|webp)$/i.test(f)) continue;
        try {
            const j = path.join(FOLDER, f);
            if (fs.statSync(j).size < 12000) continue;
            set.set(sha1(require("fs").readFileSync(j)), f);
        } catch (_) {}
    }
    return set;
}

const sha1 = (buf) => crypto.createHash("sha1").update(buf).digest("hex");

(async () => {
    console.log(`\n  ═══ LENGKAPI FOTO BERITA ${MODE_UJI ? "(UJI — tidak disimpan)" : ""} ═══\n`);

    const { data: kosong } = await sb
        .from("news_articles")
        .select("id,title,slug,category,image_source_url")
        .eq("status", "published")
        .is("image_url", null)
        .order("id", { ascending: true });

    console.log(`  berita tanpa foto: ${(kosong || []).length}\n`);
    if (!kosong || !kosong.length) { console.log("  tidak ada yang perlu diperbaiki.\n"); return; }

    const sidik = sidikGambarLama();
    console.log(`  foto lama diperiksa: ${sidik.size} berkas\n`);

    let dapat = 0, gagal = 0, kembar = 0;
    const laporan = [];

    for (const a of kosong) {
        let hasil = "gagal ambil tautan gambar";
        try {
            const urlGambar = await gambarFiturDariSumber(a.image_source_url);
            if (!urlGambar) {
                gagal += 1;
                laporan.push({ id: a.id, judul: a.title, hasil });
                if (process.env.FOTO_DEBUG) console.log(`      >> [${a.id}] buntu di gambarFiturDariSumber`);
                continue;
            }

            let buf;
            try { buf = await ambil(urlGambar, 35000); }
            catch (e) { hasil = "gagal unduh gambar"; gagal += 1; laporan.push({ id: a.id, judul: a.title, hasil }); continue; }

            if (!buf || buf.length < 12000) {
                hasil = "gambar terlalu kecil (bukan foto)";
                gagal += 1; laporan.push({ id: a.id, judul: a.title, hasil }); continue;
            }

            const s = sha1DariBuffer(buf);
            if (sidik.has(s)) {
                hasil = "foto kembar dengan " + sidik.get(s) + " — dibuang";
                kembar += 1; laporan.push({ id: a.id, judul: a.title, hasil }); continue;
            }

            const nama = "berita-" + a.slug.replace(/[^a-z0-9-]/g, "").slice(0, 60) + ".jpg";
            if (!MODE_UJI) {
                fs.writeFileSync(path.join(FOLDER, nama), buf);
                const kreditSumber = (() => {
                    try { return new URL(a.image_source_url).hostname.replace("www.", ""); } catch (_) { return "sumber"; }
                })();
                const { error } = await sb.from("news_articles").update({
                    image_url: `/images/${nama}`,
                    image_alt: a.title,
                    image_credit: `Foto: ${kreditSumber} — diolah NexShop Editorial`,
                    updated_at: new Date().toISOString()
                }).eq("id", a.id);
                if (error) { hasil = "gagal simpan: " + error.message.slice(0, 40); gagal += 1; laporan.push({ id: a.id, judul: a.title, hasil }); continue; }
            }

            sidik.set(s, nama);
            dapat += 1;
            laporan.push({ id: a.id, judul: a.title, hasil: MODE_UJI ? "siap (" + Math.round(buf.length / 1024) + " KB)" : "beres: " + nama });
            console.log(`    ✅ [${a.id}] ${a.title.slice(0, 46)} → ${MODE_UJI ? "siap" : nama}`);
            await new Promise((r) => setTimeout(r, 300));
        } catch (e) {
            gagal += 1;
            laporan.push({ id: a.id, judul: a.title, hasil: "galat: " + e.message.slice(0, 40) });
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`    dapat foto    : ${dapat}`);
    console.log(`    foto kembar   : ${kembar} (dibuang, tidak dipasang)`);
    console.log(`    gagal         : ${gagal}`);

    if (gagal) {
        console.log("\n  yang gagal (perlu cara lain):");
        laporan.filter((x) => /gagal|galat|kecil/.test(x.hasil)).slice(0, 10)
            .forEach((x) => console.log(`    [${x.id}] ${x.hasil} — ${x.judul.slice(0, 44)}`));
    }

    fs.writeFileSync(path.resolve(__dirname, "laporan-foto.json"), JSON.stringify(laporan, null, 2));

    if (!MODE_UJI) {
        const { count } = await sb.from("news_articles").select("id", { count: "exact", head: true }).is("image_url", null).eq("status", "published");
        console.log(`\n  sisa berita tanpa foto: ${count}\n`);
    } else {
        console.log("\n  (mode uji — tidak ada yang disimpan)\n");
    }
})().catch((e) => console.log("  ❌ " + e.message));
