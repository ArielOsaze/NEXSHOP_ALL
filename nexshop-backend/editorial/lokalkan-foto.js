/*
  LOKALKAN FOTO REMOTE (Wikimedia) + ISI 2 BERITA TANPA FOTO
  ═══════════════════════════════════════════════════════════════════════

  MASALAH
    Masih ada artikel yang `image_url`-nya menunjuk langsung ke
    upload.wikimedia.org / thumb.wikimedia.org. Saat banyak pengunjung,
    Wikimedia menjawab HTTP 429 (rate limit) -> thumbnail kosong di portal
    milik sendiri. Foto pihak lain tidak boleh jadi titik gagal produksi.

  JALAN KELUAR
    Unduh setiap gambar remote ke folder images lokal, simpan dengan sidik
    jari, lalu update DB ke /images/<berkas>. Selesai itu portal tidak lagi
    memanggil Wikimedia.

  PEMAKAIAN (di server)
    node editorial/lokalkan-foto.js uji
    node editorial/lokalkan-foto.js
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const crypto = require("crypto");
const sb = require("../config/db");

const UJI = process.argv[2] === "uji";
const FOLDER = path.resolve(__dirname, "..", "..", "nexshop-frontend", "images");
const JEDA = 700;

function ambil(url, t = 30000) {
    return new Promise((a, b) => {
        const r = https.get(url, {
            headers: {
                "User-Agent": "NexShopPortal/1.0 (news thumbnail mirror; contact: editorial@nexshop.cloud)",
                Accept: "image/*"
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

(async () => {
    console.log(`\n  ═══ LOKALKAN FOTO REMOTE ${UJI ? "(UJI)" : ""} ═══\n`);

    const { data } = await sb
        .from("news_articles")
        .select("id,title,slug,image_url,image_credit")
        .eq("status", "published")
        .like("image_url", "http%")
        .order("id", { ascending: true });

    console.log(`  artikel dengan foto remote: ${(data || []).length}\n`);

    const sidik = kumpulkanSidik();
    let berhasil = 0, gagal = 0;

    for (const a of data || []) {
        if (UJI) { console.log(`    [${a.id}] ${String(a.image_url).slice(0, 80)}`); continue; }
        try {
            // URL Wikimedia wajib tanpa parameter (parameter pernah merusak 327 foto)
            const url = String(a.image_url).split("?")[0];
            const buf = await ambil(url);
            if (!buf || buf.length < 12000) throw new Error("terlalu kecil");

            const s = sha1Buf(buf);
            if (sidik.has(s)) throw new Error("sudah dipakai: " + sidik.get(s));

            const nama = "lokal-" + String(a.id) + ".jpg";
            fs.writeFileSync(path.join(FOLDER, nama), buf);
            sidik.set(s, nama);

            const { error } = await sb.from("news_articles").update({
                image_url: `/images/${nama}`,
                image_alt: a.title,
                image_credit: a.image_credit || "Foto: dokumentasi sumber — diolah NexShop Editorial",
                updated_at: new Date().toISOString()
            }).eq("id", a.id);
            if (error) throw new Error(error.message.slice(0, 40));

            berhasil += 1;
            console.log(`    ✅ [${a.id}] -> ${nama}`);
        } catch (e) {
            gagal += 1;
            console.log(`    ❌ [${a.id}] ${e.message.slice(0, 50)} — ${String(a.title).slice(0, 40)}`);
        }
        await new Promise((r) => setTimeout(r, JEDA));
    }

    if (!UJI) {
        console.log(`\n  ═══ HASIL ═══\n    dilokalkan: ${berhasil} · gagal: ${gagal}`);
        const { count } = await sb.from("news_articles").select("id", { count: "exact", head: true }).like("image_url", "http%");
        console.log(`    sisa foto remote: ${count}\n`);
    }
})().catch((e) => console.log("  ❌ " + e.message));
