/*
  ISI 15 FOTO TERAKHIR: cari gambar HERO di pustaka media sumber
  ═══════════════════════════════════════════════════════════════════════

  Sisa 15 berita tanpa foto adalah artikel "hero counter" One Esports yang
  hanya punya SATU gambar (sudah dipakai berita lain). Jalan keluarnya:
  cari di PUSTAKA MEDIA sumber gambar lain tentang hero yang sama
  (nama hero disebut di judul), pilih yang belum dipakai siapa pun.
  Tetap berkaitan: hero yang sama, momen yang berbeda.

  PEMAKAIAN (di server)
    node editorial/isi-foto-hero.js uji
    node editorial/isi-foto-hero.js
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

/* Nama hero/nama kunci dari judul untuk pencarian media. */
function kataKunciDariJudul(judul) {
    const HERO = /(counter|hero)\s+([A-Za-z]+)/i;
    const m = String(judul).match(HERO);
    if (m && m[2] && m[2].length > 2) return m[2];
    const kata = String(judul).split(/\s+/).filter((w) => /^[A-Z][a-z]{2,}$/.test(w));
    return kata[0] || "";
}

/* Cari media di pustaka sumber (search). */
async function cariMedia(host, kata) {
    const raw = await ambil(`https://${host}/wp-json/wp/v2/media?search=${encodeURIComponent(kata)}&per_page=20&_fields=source_url`);
    if (!raw) return [];
    try {
        const j = JSON.parse(raw.toString("utf8"));
        return (j || []).map((x) => x.source_url).filter(Boolean);
    } catch (_) { return []; }
}

const namaAman = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 64);

(async () => {
    console.log(`\n  ═══ ISI FOTO HERO ${MODE_UJI ? "(UJI)" : ""} ═══\n`);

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
        let host = "";
        try { host = new URL(b.image_source_url).hostname.replace("www.", ""); } catch (_) {}

        const kata = kataKunciDariJudul(b.title);
        const daftar = kata ? await cariMedia(host, kata) : [];
        await new Promise((r) => setTimeout(r, JEDA));

        let selesai = false;
        for (const url of daftar) {
            if (selesai) break;
            if (!/\.(jpe?g|png|webp)$/i.test(url)) continue;
            let buf = null;
            try { buf = await ambil(url); } catch (_) {}
            if (!buf || buf.length < 12000) continue;

            const s = sha1Buf(buf);
            if (sidik.has(s)) continue;

            const nama = "hero-" + namaAman(b.slug) + ".jpg";
            if (MODE_UJI) {
                console.log(`    📋 [${b.id}] ${b.title.slice(0, 40)} → ${nama} (cari: "${kata}")`);
                dipasang += 1;
                selesai = true;
                continue;
            }

            fs.writeFileSync(path.join(FOLDER, nama), buf);
            sidik.set(s, nama);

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
        }
        if (!selesai) {
            gagal += 1;
            console.log(`    ❌ [${b.id}] tidak ada media "${kata}" — ${b.title.slice(0, 40)}`);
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
