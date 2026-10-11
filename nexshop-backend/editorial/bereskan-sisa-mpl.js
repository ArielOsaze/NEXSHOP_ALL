/*
  BERESKAN 3 BERITA TANPA FOTO + 1 FOTO KEMBAR
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "gabole ada yg belum selesai jangan setengah setengah harus selsai smua"
    "sama foto berita gabole ada foto yg sama di berita yg beda"

  MASALAH:
    [921] Libas FUT Esports, Bigetron by Vitality Lolos ke Perempat Final  -> TANPA FOTO
    [984] Sarat pujian, Oner beberkan alasan EVOS rekrut Alberttt        -> TANPA FOTO
    [993] RRQ Hoshi tendang Vamos ke lower bracket, karpet merah Raja     -> TANPA FOTO
    [934] & [955] memakai gambar yang SAMA (mplb-013.jpg)                 -> KEMBAR

  CARA MEMPERBAIKI:
    Semua berita ini berasal dari One Esports ID. REST API mereka masih
    menyimpan gambar fitur untuk setiap artikel, jadi kita ambil ulang
    dari sana dengan mencari berdasarkan slug artikel.

  PEMAKAIAN
    node bereskan-sisa-mpl.js
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const L = require("./lib-berita.js");

const FOLDER = path.resolve(__dirname, "..", "..", "nexshop-frontend", "images");

// Berita yang perlu diperbaiki
const PERLU_FOTO = [921, 984, 993];
const KEMBAR = { id: 955, gantiKe: "mplb-955.jpg" };

function ambil(url, timeout = 35000) {
    return new Promise((s, g) => {
        const req = https.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
                "Accept": "application/json"
            },
            timeout
        }, (r) => {
            if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) {
                r.resume(); return ambil(r.headers.location, timeout).then(s).catch(g);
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

function unduh(url, tujuan) {
    return new Promise((s) => {
        const req = https.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
                "Referer": url
            },
            timeout: 30000
        }, (r) => {
            if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) {
                r.resume(); return unduh(r.headers.location, tujuan).then(s);
            }
            if (r.statusCode !== 200) { r.resume(); return s(-1); }
            const p = fs.createWriteStream(tujuan);
            r.pipe(p);
            p.on("finish", () => { p.close(); s(fs.statSync(tujuan).size); });
        });
        req.on("error", () => s(-1));
        req.on("timeout", () => { req.destroy(); s(-1); });
    });
}

// Cari gambar fitur dari REST API berdasarkan slug artikel
async function cariGambarDariSlug(dasar, slug) {
    try {
        const raw = await ambil(`${dasar}/wp-json/wp/v2/posts?slug=${encodeURIComponent(slug)}&_embed`);
        const posts = JSON.parse(raw);
        if (!Array.isArray(posts) || !posts[0]) return null;
        const m = posts[0]._embedded && posts[0]._embedded["wp:featuredmedia"] && posts[0]._embedded["wp:featuredmedia"][0];
        if (!m) return null;
        return m.source_url
            || (m.media_details && m.media_details.sizes
                && (m.media_details.sizes.full || m.media_details.sizes.large)
                && (m.media_details.sizes.full || m.media_details.sizes.large).source_url)
            || null;
    } catch (e) {
        return null;
    }
}

(async () => {
    console.log(`\n  ═══ BERESKAN SISA FOTO MPL ═══\n`);

    const sb = L.db();

    // ── 1. Tiga berita tanpa foto ──────────────────────────────────────
    const { data: artikel } = await sb.from("news_articles")
        .select("id,title,slug,image_source_url")
        .in("id", PERLU_FOTO);

    const sumber5 = JSON.parse(fs.readFileSync(path.resolve(__dirname, "artikel-5situs.json"), "utf8"));

    for (const a of artikel || []) {
        console.log(`  [${a.id}] ${String(a.title).slice(0, 60)}`);

        // Cari artikel sumbernya (cocokkan judul setelah dibersihkan)
        const kunci = String(a.title).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        let kandidat = sumber5.find((x) => {
            const k = String(x.judul).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
            return k === kunci || k.startsWith(kunci.slice(0, 40)) || kunci.startsWith(k.slice(0, 40));
        });

        if (!kandidat) {
            console.log(`      ⚠  tidak ada di daftar sumber, coba cari langsung di One Esports`);
            // Coba cari lewat REST API One Esports dengan pencarian
            try {
                const raw = await ambil(`https://www.oneesports.id/wp-json/wp/v2/posts?search=${encodeURIComponent(String(a.title).slice(0, 40))}&per_page=3&_embed`);
                const posts = JSON.parse(raw);
                if (Array.isArray(posts) && posts[0]) {
                    const m = posts[0]._embedded && posts[0]._embedded["wp:featuredmedia"] && posts[0]._embedded["wp:featuredmedia"][0];
                    if (m && m.source_url) kandidat = { judul: posts[0].title.rendered, gambar: m.source_url, sumber: "One Esports ID", url: posts[0].link };
                }
            } catch (e) {}
        }

        if (!kandidat || !kandidat.gambar) {
            console.log(`      ❌ gambar tidak ditemukan\n`);
            continue;
        }

        const namaBaru = `mplb-${a.id}.jpg`;
        const tujuan = path.join(FOLDER, namaBaru);
        const ukuran = await unduh(kandidat.gambar, tujuan);

        if (ukuran > 8000) {
            const { error } = await sb.from("news_articles").update({
                image_url: `/images/${namaBaru}`,
                image_alt: a.title,
                image_credit: `Foto: ${kandidat.sumber} — diolah NexShop Editorial`,
                image_source_url: kandidat.url || null
            }).eq("id", a.id);

            if (error) console.log(`      ❌ ${error.message.slice(0, 50)}\n`);
            else console.log(`      ✅ ${namaBaru} (${ukuran} byte) dari ${kandidat.sumber}\n`);
        } else {
            try { fs.unlinkSync(tujuan); } catch (e) {}
            console.log(`      ❌ unduh gagal (${ukuran})\n`);
        }

        await new Promise((r) => setTimeout(r, 700));
    }

    // ── 2. Foto kembar: ganti [955] dengan gambar lain ─────────────────
    console.log(`  ── foto kembar [934] & [955] ──\n`);

    const { data: b955 } = await sb.from("news_articles").select("id,title,image_source_url").eq("id", KEMBAR.id);
    const sumber955 = (b955 && b955[0] && b955[0].image_source_url) || "";

    if (sumber955) {
        const slug = String(sumber955).replace(/\/$/, "").split("/").pop();
        const dasar = new URL(sumber955).origin;
        console.log(`  [${KEMBAR.id}] ${String(b955[0].title).slice(0, 58)}`);
        console.log(`      sumber: ${sumber955.slice(0, 74)}`);

        const g = await cariGambarDariSlug(dasar, slug);
        if (g) {
            const tujuan = path.join(FOLDER, KEMBAR.gantiKe);
            const ukuran = await unduh(g, tujuan);
            if (ukuran > 8000) {
                const { error } = await sb.from("news_articles").update({
                    image_url: `/images/${KEMBAR.gantiKe}`
                }).eq("id", KEMBAR.id);
                if (error) console.log(`      ❌ ${error.message.slice(0, 50)}`);
                else console.log(`      ✅ ${KEMBAR.gantiKe} (${ukuran} byte) -- foto tidak kembar lagi`);
            } else {
                try { fs.unlinkSync(tujuan); } catch (e) {}
                console.log(`      ❌ unduh gagal (${ukuran})`);
            }
        } else {
            console.log(`      ❌ gambar fitur tidak ditemukan di REST API`);
        }
    } else {
        console.log(`  ⚠  [${KEMBAR.id}] tidak punya image_source_url`);
    }

    // ── Verifikasi akhir ───────────────────────────────────────────────
    console.log(`\n  ── VERIFIKASI ULANG ──\n`);

    const { data: semua } = await sb.from("news_articles").select("id,title,image_url,image_credit");
    const tanpa = (semua || []).filter((x) => !x.image_url);
    const kembar = [];
    const peta = {};
    for (const x of semua || []) {
        if (!x.image_url) continue;
        if (peta[x.image_url]) kembar.push([peta[x.image_url], x]);
        else peta[x.image_url] = x;
    }

    console.log(`    total berita   : ${(semua || []).length}`);
    console.log(`    TANPA FOTO     : ${tanpa.length}  ${tanpa.length === 0 ? "✅" : "❌"}`);
    console.log(`    FOTO KEMBAR    : ${kembar.length}  ${kembar.length === 0 ? "✅" : "❌"}`);
    console.log(`    TANPA KREDIT   : ${(semua || []).filter((x) => x.image_url && !x.image_credit).length}`);

    tanpa.slice(0, 5).forEach((x) => console.log(`      [${x.id}] ${String(x.title).slice(0, 54)}`));
    kembar.slice(0, 5).forEach(([a, b]) => console.log(`      ${a.image_url}: [${a.id}] & [${b.id}]`));
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
