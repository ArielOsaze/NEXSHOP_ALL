/*
  AUDIT FOTO LANJUTAN: 103 berita yang gambar fiturnya sudah dipakai / gagal
  ═══════════════════════════════════════════════════════════════════════

  Hasil audit pertama (447 berita):
    cocok  188 · diganti 156 · kembar 66 · gagal 37

  "kembar" = gambar fitur artikel sumber SUDAH dipakai berita lain.
  "gagal"  = halaman sumber tak terbuka / tak punya gambar fitur.

  Skrip ini menangani keduanya: kikis HALAMAN sumber, kumpulkan semua
  gambar (og, twitter, JSON-LD, <img>), ambil yang pertama BELUM dipakai
  berita mana pun, pasang. Kalau tidak ada yang unik, berita dibiarkan dan
  dilaporkan — foto melenceng tidak boleh dipasang.

  PEMAKAIAN
    node editorial/audit-foto-lanjut.js uji
    node editorial/audit-foto-lanjut.js
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const crypto = require("crypto");
const sb = require("../config/db");

const UJI = process.argv[2] === "uji";
const FOLDER = path.resolve(__dirname, "..", "..", "nexshop-frontend", "images");
const LAPORAN = path.resolve(__dirname, "laporan-audit-foto.json");
const JEDA = 450;

function ambil(url, t = 25000) {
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

function semuaGambar(html) {
    const out = [];
    const pola = [
        /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/gi,
        /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/gi,
        /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/gi,
        /"image"\s*:\s*\{?\s*"url"\s*:\s*"([^"]+)"/gi,
        /<img[^>]+src=["']([^"']+\.(?:jpe?g|png|webp)[^"']*)["']/gi
    ];
    for (const p of pola) {
        for (const m of html.matchAll(p)) {
            const u = m[1].replace(/&amp;/g, "&").replace(/\\\//g, "/");
            if (/^https?:\/\//i.test(u) && /\.(jpe?g|png|webp)/i.test(u.split("?")[0])) out.push(u);
        }
    }
    return [...new Set(out)];
}

const namaAman = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 55);

(async () => {
    console.log(`\n  ═══ AUDIT FOTO LANJUTAN ${UJI ? "(UJI)" : ""} ═══\n`);

    if (!fs.existsSync(LAPORAN)) { console.log("  laporan audit tidak ada\n"); return; }
    const laporan = JSON.parse(fs.readFileSync(LAPORAN, "utf8"));
    const perlu = laporan.filter((x) => x.status === "kembar" || x.status === "gagal" || x.status === "tanpa_gambar");
    console.log(`  perlu ditangani: ${perlu.length}\n`);

    const antre = UJI ? perlu.slice(0, 8) : perlu;
    const sidik = kumpulkanSidik();
    let berhasil = 0, gagal = 0;
    const hasilBaru = [];

    for (const it of antre) {
        const { data } = await sb.from("news_articles").select("id,title,slug,image_source_url,image_url").eq("id", it.id).single();
        if (!data || !data.image_source_url) { gagal += 1; hasilBaru.push({ id: it.id, status: "tanpa_sumber" }); continue; }

        let html;
        try { html = (await ambil(data.image_source_url)).toString("utf8"); }
        catch (e) { gagal += 1; hasilBaru.push({ id: it.id, status: "gagal_buka" }); console.log(`    ❌ [${it.id}] sumber tak terbuka`); continue; }

        const daftar = semuaGambar(html);
        let terpasang = null;

        for (const url of daftar) {
            let buf;
            try { buf = await ambil(url); } catch (_) { continue; }
            if (!buf || buf.length < 12000) continue;
            const s = sha1Buf(buf);
            if (sidik.has(s)) continue;

            const nama = "audit2-" + it.id + "-" + namaAman(data.slug) + ".jpg";
            if (UJI) { terpasang = nama; break; }
            fs.writeFileSync(path.join(FOLDER, nama), buf);
            sidik.set(s, nama);

            let host = "sumber";
            try { host = new URL(data.image_source_url).hostname.replace("www.", ""); } catch (_) {}

            const { error } = await sb.from("news_articles").update({
                image_url: `/images/${nama}`,
                image_alt: data.title,
                image_credit: `Foto: ${host} — diolah NexShop Editorial`,
                updated_at: new Date().toISOString()
            }).eq("id", it.id);
            if (error) continue;
            terpasang = nama;
            break;
        }

        if (terpasang) {
            berhasil += 1;
            hasilBaru.push({ id: it.id, status: "diganti_lanjut", keterangan: terpasang });
            console.log(`    ✅ [${it.id}] ${String(data.title).slice(0, 42)} -> ${terpasang}`);
        } else {
            gagal += 1;
            hasilBaru.push({ id: it.id, status: "tidak_ada_alternatif" });
            console.log(`    ⚠️  [${it.id}] tanpa gambar alternatif unik — ${String(data.title).slice(0, 40)}`);
        }
        await new Promise((r) => setTimeout(r, JEDA));
    }

    console.log(`\n  ═══ HASIL ═══\n    dipasang: ${berhasil} · tidak ada alternatif: ${gagal}`);

    if (!UJI) {
        const peta = new Map(laporan.map((x) => [x.id, x]));
        hasilBaru.forEach((h) => {
            const lama = peta.get(h.id) || { id: h.id };
            peta.set(h.id, { ...lama, status: h.status, keterangan: h.keterangan || lama.keterangan });
        });
        fs.writeFileSync(LAPORAN, JSON.stringify([...peta.values()], null, 1));
        const { count } = await sb.from("news_articles").select("id", { count: "exact", head: true }).is("image_url", null).eq("status", "published");
        console.log(`    sisa tanpa foto: ${count}\n`);
    }
})().catch((e) => console.log("  ❌ " + e.message));
