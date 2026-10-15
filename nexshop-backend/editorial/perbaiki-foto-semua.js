/*
  PERBAIKI SEMUA FOTO: kosong + melenceng
  ═══════════════════════════════════════════════════════════════════════

  KELUHAN PEMILIK TOKO (verbatim):
    "masih banyak berita yg gada foto thumnailnya alias rusak"
    "banyak berita yg ga sesuai foto thumnail jauh beda ga ada hubungannya"

  APA YANG DIKERJAKAN
    1. 33 berita tanpa foto   -> ambil gambar fitur artikel sumbernya
       (og:image / featured media), unduh, pasang.
    2. 163 berita yang fotonya dari Wikimedia Commons (terbukti sering
       melenceng: judul Indonesia dicocokkan ke nama berkas asing) ->
       GANTI dengan gambar fitur artikel sumbernya sendiri. Gambar fitur
       sumber dijamin berkaitan karena dipilih penulis artikelnya.

  ATURAN
    - Tidak ada foto kembar (sidik jari sha1, dibandingkan dengan semua
      foto lama DAN foto yang baru dipasang di jalur yang sama)
    - Kredit ditulis: "Foto: <sumber> — diolah NexShop Editorial"
    - Setiap permintaan diberi jeda 700 ms + ulang 2x, karena One Esports
      membatasi laju permintaan (429). Itu penyebab skrip lama gagal.
    - Kalau sumber tidak bisa memberikan gambar, berita DIBIARKAN (tidak
      diganti dengan gambar tebakan) dan dicatat untuk ditangani manual.

  PEMAKAIAN (di server)
    node editorial/perbaiki-foto-semua.js uji    # lihat rencana saja
    node editorial/perbaiki-foto-semua.js        # kerjakan
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const crypto = require("crypto");
const sb = require("../config/db");

const MODE_UJI = process.argv[2] === "uji";
const FOLDER = path.resolve(__dirname, "..", "..", "nexshop-frontend", "images");
const JEDA_MS = 700;

const POLA_OG = [
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i
];

function ambil(url, t = 30000) {
    return new Promise((a, b) => {
        const r = https.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
                Accept: "application/json,image/*"
            },
            timeout: t
        }, (x) => {
            if (x.statusCode >= 300 && x.statusCode < 400 && x.headers.location) {
                x.resume();
                const n = x.headers.location.startsWith("http") ? x.headers.location : new URL(x.headers.location, url).href;
                return ambil(n, t).then(a).catch(b);
            }
            if (x.statusCode !== 200) { x.resume(); return b(new Error("HTTP " + x.statusCode)); }
            const p = [];
            x.on("data", (c) => p.push(c));
            x.on("end", () => a(Buffer.concat(p)));
        });
        r.on("error", b);
        r.on("timeout", () => { r.destroy(); b(new Error("timeout")); });
    });
}

/* Coba berkali-kali dengan jeda (lawan batas laju 429). */
async function ambilUlang(url, kali = 2) {
    for (let i = 0; i < kali; i++) {
        try { return await ambil(url); }
        catch (e) {
            if (i < kali - 1) await new Promise((r) => setTimeout(r, JEDA_MS * (i + 2)));
        }
    }
    return null;
}

/* Tiga jalur gambar fitur sumber, sama seperti yang terbukti bekerja:
   1. tautan langsung berkas gambar
   2. REST API: posts?slug -> featured_media -> media/<id>
   3. og:image dari halaman artikel */
async function gambarFiturSumber(urlArtikel) {
    if (!urlArtikel) return null;
    let u;
    try { u = new URL(urlArtikel); } catch (_) { return null; }
    if (/\.(jpe?g|png|webp|gif)$/i.test(u.pathname)) return urlArtikel;

    const potongan = u.pathname.split("/").filter(Boolean);
    const slug = potongan[potongan.length - 1] || "";

    if (slug) {
        const raw = await ambilUlang(`${u.origin}/wp-json/wp/v2/posts?slug=${encodeURIComponent(slug)}&_fields=jetpack_featured_media_url,featured_media`);
        if (raw) {
            try {
                const j = JSON.parse(raw.toString("utf8"));
                if (Array.isArray(j) && j[0]) {
                    if (j[0].jetpack_featured_media_url) return j[0].jetpack_featured_media_url;
                    if (j[0].featured_media) {
                        const mRaw = await ambilUlang(`${u.origin}/wp-json/wp/v2/media/${j[0].featured_media}?_fields=source_url,media_details`);
                        if (mRaw) {
                            const m = JSON.parse(mRaw.toString("utf8"));
                            if (m.media_details && m.media_details.sizes) {
                                const p = m.media_details.sizes.large || m.media_details.sizes.full || m.media_details.sizes.medium_large;
                                if (p && p.source_url) return p.source_url;
                            }
                            if (m.source_url) return m.source_url;
                        }
                    }
                }
            } catch (_) {}
        }
    }

    const htmlRaw = await ambilUlang(urlArtikel, 1);
    if (htmlRaw) {
        const html = htmlRaw.toString("utf8").slice(0, 500000);
        for (const p of POLA_OG) {
            const c = html.match(p);
            if (c && c[1]) return c[1];
        }
    }
    return null;
}

function sha1Buf(buf) { return crypto.createHash("sha1").update(buf).digest("hex"); }
const sha1File = (p) => sha1Buf(fs.readFileSync(p));

function kumpulkanSidik() {
    const set = new Map();
    if (!fs.existsSync(FOLDER)) return set;
    for (const f of fs.readdirSync(FOLDER)) {
        if (!/\.(jpe?g|png|webp)$/i.test(f)) continue;
        try {
            const j = path.join(FOLDER, f);
            if (fs.statSync(j).size < 12000) continue;
            set.set(sha1File(j), f);
        } catch (_) {}
    }
    return set;
}

const namaAman = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 70);

(async () => {
    console.log(`\n  ═══ PERBAIKI SEMUA FOTO ${MODE_UJI ? "(UJI)" : ""} ═══\n`);

    const { data: semua } = await sb
        .from("news_articles")
        .select("id,title,slug,category,image_url,image_credit,image_source_url")
        .eq("status", "published")
        .order("id", { ascending: true });

    const tanpaFoto = semua.filter((b) => !b.image_url);
    const dariWikimedia = semua.filter((b) =>
        b.image_url && /wikimedia|commons|CC BY/i.test(b.image_credit || "") && b.image_source_url
    );

    const target = [
        ...tanpaFoto.map((b) => ({ ...b, alasan: "kosong" })),
        ...dariWikimedia.map((b) => ({ ...b, alasan: "melenceng-risiko" }))
    ];

    console.log(`  tanpa foto        : ${tanpaFoto.length}`);
    console.log(`  foto Wikimedia    : ${dariWikimedia.length}`);
    console.log(`  total ditangani   : ${target.length}\n`);

    const sidik = kumpulkanSidik();
    console.log(`  sidik foto lama   : ${sidik.size} berkas\n`);

    let dipasang = 0, dikembalikan = 0, tidakAdaSumber = 0, gagalUnduh = 0, kembar = 0;
    const laporan = [];

    for (const b of target) {
        if (!b.image_source_url) {
            tidakAdaSumber += 1;
            laporan.push({ id: b.id, judul: b.title, hasil: "tanpa tautan sumber" });
            continue;
        }

        const urlGambar = await gambarFiturSumber(b.image_source_url);
        await new Promise((r) => setTimeout(r, JEDA_MS));

        if (!urlGambar) {
            gagalUnduh += 1;
            laporan.push({ id: b.id, judul: b.title, hasil: "sumber tidak memberi gambar" });
            continue;
        }

        const buf = await ambilUlang(urlGambar, 2);
        if (!buf || buf.length < 12000) {
            gagalUnduh += 1;
            laporan.push({ id: b.id, judul: b.title, hasil: "unduhan gambar gagal/kecil" });
            continue;
        }

        const s = sha1Buf(buf);
        if (sidik.has(s)) {
            // Foto yang benar ternyata sudah ada (mungkin dipakai berita lain)
            if (b.image_url && sidik.get(s) === b.image_url.split("/").pop()) {
                // foto sekarang sudah sama dengan foto sumber -> tidak ada yang diubah
                laporan.push({ id: b.id, judul: b.title, hasil: "sudah cocok" });
            } else {
                kembar += 1;
                laporan.push({ id: b.id, judul: b.title, hasil: "kembar dengan " + sidik.get(s) });
            }
            continue;
        }

        const nama = (b.alasan === "kosong" ? "berita-" : "ganti-") + namaAman(b.slug) + ".jpg";

        if (MODE_UJI) {
            laporan.push({ id: b.id, judul: b.title, hasil: "rencana: " + nama + " (" + Math.round(buf.length / 1024) + " KB)" });
            dipasang += 1;
            continue;
        }

        fs.writeFileSync(path.join(FOLDER, nama), buf);
        sidik.set(s, nama);

        const hostSumber = (() => {
            try { return new URL(b.image_source_url).hostname.replace("www.", ""); } catch (_) { return "sumber"; }
        })();

        const { error } = await sb.from("news_articles").update({
            image_url: `/images/${nama}`,
            image_alt: b.title,
            image_credit: `Foto: ${hostSumber} — diolah NexShop Editorial`,
            updated_at: new Date().toISOString()
        }).eq("id", b.id);

        if (error) {
            laporan.push({ id: b.id, judul: b.title, hasil: "gagal simpan: " + error.message.slice(0, 40) });
        } else {
            dipasang += 1;
            laporan.push({ id: b.id, judul: b.title, hasil: "dipasang: " + nama });
            console.log(`    ✅ [${b.id}] ${b.title.slice(0, 44)} → ${nama}`);
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`    dipasang / rencana : ${dipasang}`);
    console.log(`    tanpa tautan sumber: ${tidakAdaSumber}`);
    console.log(`    sumber tak memberi : ${gagalUnduh}`);
    console.log(`    foto kembar        : ${kembar}`);

    if (gagalUnduh || tidakAdaSumber) {
        console.log("\n  yang belum beres (butuh cara manual):");
        laporan.filter((x) => /tanpa tautan|tidak memberi|gagal/i.test(x.hasil)).slice(0, 12)
            .forEach((x) => console.log(`    [${x.id}] ${x.hasil} — ${x.judul.slice(0, 40)}`));
    }

    fs.writeFileSync(path.resolve(__dirname, "laporan-foto-semua.json"), JSON.stringify(laporan, null, 2));

    if (!MODE_UJI) {
        const { count } = await sb.from("news_articles").select("id", { count: "exact", head: true }).is("image_url", null).eq("status", "published");
        console.log(`\n  sisa tanpa foto: ${count}`);
    }
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
