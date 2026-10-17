/*
  ISI 15 FOTO TERAKHIR v2: kikis halaman artikel sumber
  ═══════════════════════════════════════════════════════════════════════

  Gambar fitur (og:image) 15 berita ini sudah dipakai berita lain, dan
  REST sumber tidak memberi gambar lain. Jalan keluar terakhir: kikis
  HALAMAN artikel sumbernya langsung, kumpulkan SEMUA gambar (og:image,
  twitter:image, schema.org, <img>), pilih yang pertama belum dipakai.
  Kalau tetap tidak ada yang unik, berita dibiarkan (aturan: foto yang
  salah tidak boleh dipasang).

  PEMAKAIAN (di server)
    node editorial/isi-foto-kikis.js uji
    node editorial/isi-foto-kikis.js
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const crypto = require("crypto");
const sb = require("../config/db");

const MODE_UJI = process.argv[2] === "uji";
const FOLDER = path.resolve(__dirname, "..", "..", "nexshop-frontend", "images");
const JEDA = 500;

function ambil(url, t = 30000) {
    return new Promise((a, b) => {
        const r = https.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
                Accept: "*/*"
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

const sha1Buf = (b) => crypto.createHash("sha1").update(b).digest("hex");

function kumpulkanSidik() {
    const set = new Map();
    if (!fs.existsSync(FOLDER)) return set;
    for (const f of fs.readdirSync(FOLDER)) {
        if (!/\.(jpe?g|png|webp)$/i.test(f)) continue;
        try {
            const j = path.join(FOLDER, f);
            if (fs.statSync(j).size < 12000) continue;
            set.set(sha1Buf(fs.readFileSync(j)), f);
        } catch (_) {}
    }
    return set;
}

/* SEMUA kandidat gambar dari HTML halaman artikel. */
function gambarDariHtml(html) {
    const hasil = [];
    const ambilSemua = (re) => {
        for (const m of html.matchAll(re)) hasil.push(m[1]);
    };
    ambilSemua(/<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/gi);
    ambilSemua(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/gi);
    ambilSemua(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/gi);
    ambilSemua(/<img[^>]+src=["']([^"']+\.(?:jpe?g|png|webp)[^"']*)["']/gi);
    const unik = [...new Set(hasil.map((x) => x.replace(/&amp;/g, "&")))];
    return unik.filter((u) => /\.(jpe?g|png|webp)/i.test(u));
}

const namaAman = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 64);

(async () => {
    console.log(`\n  ═══ ISI FOTO: KIKIS HALAMAN ${MODE_UJI ? "(UJI)" : ""} ═══\n`);

    const { data: kosong } = await sb
        .from("news_articles")
        .select("id,title,slug,image_source_url")
        .eq("status", "published")
        .is("image_url", null)
        .order("id", { ascending: true });

    console.log(`  sisa tanpa foto: ${(kosong || []).length}\n`);

    const sidik = kumpulkanSidik();
    let dipasang = 0, gagal = 0;

    for (const b of kosong || []) {
        if (!b.image_source_url) { gagal += 1; continue; }

        let html = null;
        try { html = (await ambil(b.image_source_url)).toString("utf8"); } catch (e) { console.log(`    ❌ [${b.id}] halaman tak terbuka — ${b.title.slice(0, 36)}`); gagal += 1; continue; }

        const daftar = gambarDariHtml(html);
        await new Promise((r) => setTimeout(r, JEDA));

        let selesai = false;
        for (const url of daftar) {
            if (selesai) break;
            let buf = null;
            try { buf = await ambil(url.startsWith("http") ? url : new URL(url, b.image_source_url).href); } catch (_) {}
            if (!buf || buf.length < 12000) continue;

            const s = sha1Buf(buf);
            if (sidik.has(s)) continue;

            const nama = "kikis-" + namaAman(b.slug) + ".jpg";
            if (MODE_UJI) {
                console.log(`    📋 [${b.id}] ${b.title.slice(0, 40)} → ${nama}`);
                dipasang += 1;
                selesai = true;
                continue;
            }

            fs.writeFileSync(path.join(FOLDER, nama), buf);
            sidik.set(s, nama);
            let host = "";
            try { host = new URL(b.image_source_url).hostname.replace("www.", ""); } catch (_) {}

            const { error } = await sb.from("news_articles").update({
                image_url: `/images/${nama}`,
                image_alt: b.title,
                image_credit: `Foto: ${host} — diolah NexShop Editorial`,
                updated_at: new Date().toISOString()
            }).eq("id", b.id);

            if (!error) {
                dipasang += 1;
                console.log(`    ✅ [${b.id}] ${b.title.slice(0, 40)} → ${nama}`);
            }
            selesai = true;
            await new Promise((r) => setTimeout(r, JEDA));
        }

        if (!selesai) {
            gagal += 1;
            console.log(`    ❌ [${b.id}] semua gambar sudah terpakai — ${b.title.slice(0, 40)}`);
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`    dipasang: ${dipasang} · gagal: ${gagal}`);

    if (!MODE_UJI) {
        const { count } = await sb.from("news_articles").select("id", { count: "exact", head: true }).is("image_url", null).eq("status", "published");
        console.log(`  sisa tanpa foto: ${count}\n`);
    }
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
