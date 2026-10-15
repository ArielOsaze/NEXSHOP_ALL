/*
  ISI 33 FOTO KOSONG DARI GAMBAR DALAM ISI ARTIKEL SUMBER
  ═══════════════════════════════════════════════════════════════════════

  KELUHAN PEMILIK TOKO (verbatim):
    "masih banyak berita yg gada foto thumnailnya alias rusak"

  KENAPA 33 INI MASIH KOSONG
    Perbaikan sebelumnya memakai gambar fitur (og:image) sumber. Untuk 33
    berita ini, gambar fiturnya SUDAH DIPAKAI berita lain (aturan "tidak ada
    foto kembar"), jadi tidak bisa dipasang.

  JALAN KELUAR
    Artikel sumber biasanya memuat BEBERAPA gambar di dalam isinya (foto
    pemain, momen pertandingan, tabel). Ambil gambar-gambar itu, pilih yang
    PERTAMA belum dipakai berita mana pun, unduh, pasang. Semua tetap
    berkaitan karena berasal dari artikel sumber yang sama.

  PEMAKAIAN (di server)
    node editorial/isi-foto-dari-isi.js uji
    node editorial/isi-foto-dari-isi.js
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const crypto = require("crypto");
const sb = require("../config/db");

const MODE_UJI = process.argv[2] === "uji";
const FOLDER = path.resolve(__dirname, "..", "..", "nexshop-frontend", "images");
const JEDA = 600;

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

/* Daftar gambar di dalam isi artikel sumber (bukan cuma gambar fitur). */
async function gambarDalamIsi(urlArtikel) {
    if (!urlArtikel) return [];
    let u;
    try { u = new URL(urlArtikel); } catch (_) { return []; }
    const potongan = u.pathname.split("/").filter(Boolean);
    const slug = potongan[potongan.length - 1] || "";
    if (!slug) return [];

    try {
        const raw = await ambil(`${u.origin}/wp-json/wp/v2/posts?slug=${encodeURIComponent(slug)}&_fields=content`);
        const j = JSON.parse(raw.toString("utf8"));
        const html = (j[0] && j[0].content && j[0].content.rendered) || "";
        const gambar = [...html.matchAll(/<img[^>]+src=["']([^"']+\.(?:jpe?g|png|webp))["']/gi)].map((m) => m[1]);
        return gambar;
    } catch (_) { return []; }
}

const namaAman = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 64);

(async () => {
    console.log(`\n  ═══ ISI FOTO DARI GAMBAR DALAM ISI ${MODE_UJI ? "(UJI)" : ""} ═══\n`);

    const { data: kosong } = await sb
        .from("news_articles")
        .select("id,title,slug,image_source_url")
        .eq("status", "published")
        .is("image_url", null)
        .order("id", { ascending: true });

    console.log(`  berita tanpa foto: ${(kosong || []).length}\n`);

    const sidik = kumpulkanSidik();
    let dipasang = 0, gagal = 0;
    const laporan = [];

    for (const b of kosong || []) {
        const daftar = await gambarDalamIsi(b.image_source_url);
        await new Promise((r) => setTimeout(r, JEDA));

        if (!daftar.length) {
            gagal += 1;
            laporan.push({ id: b.id, judul: b.title, hasil: "tidak ada gambar dalam isi" });
            continue;
        }

        let selesai = false;
        for (const url of daftar) {
            if (selesai) break;
            let buf = null;
            try { buf = await ambil(url); } catch (_) {}
            if (!buf || buf.length < 12000) continue;

            const s = sha1Buf(buf);
            if (sidik.has(s)) continue;   // sudah dipakai berita lain

            const nama = "isi-" + namaAman(b.slug) + ".jpg";
            if (MODE_UJI) {
                laporan.push({ id: b.id, judul: b.title, hasil: "rencana: " + nama + " (" + Math.round(buf.length / 1024) + " KB)" });
                dipasang += 1;
                selesai = true;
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

            if (!error) {
                dipasang += 1;
                laporan.push({ id: b.id, judul: b.title, hasil: "dipasang: " + nama });
                console.log(`    ✅ [${b.id}] ${b.title.slice(0, 44)} → ${nama}`);
            } else {
                laporan.push({ id: b.id, judul: b.title, hasil: "gagal simpan: " + error.message.slice(0, 40) });
            }
            selesai = true;
        }

        if (!selesai) {
            gagal += 1;
            laporan.push({ id: b.id, judul: b.title, hasil: "semua gambar isi sudah terpakai berita lain" });
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`    dipasang / rencana : ${dipasang}`);
    console.log(`    belum beres        : ${gagal}`);
    if (gagal) {
        console.log("\n  yang belum beres:");
        laporan.filter((x) => !x.hasil.startsWith("dipasang") && !x.hasil.startsWith("rencana")).slice(0, 12)
            .forEach((x) => console.log(`    [${x.id}] ${x.hasil} — ${x.judul.slice(0, 40)}`));
    }
    fs.writeFileSync(path.resolve(__dirname, "laporan-foto-isi.json"), JSON.stringify(laporan, null, 2));

    if (!MODE_UJI) {
        const { count } = await sb.from("news_articles").select("id", { count: "exact", head: true }).is("image_url", null).eq("status", "published");
        console.log(`\n  sisa tanpa foto: ${count}\n`);
    }
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
