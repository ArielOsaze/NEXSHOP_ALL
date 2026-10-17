/*
  AUDIT FOTO SATU PER SATU: foto wajib gambar fitur artikel sumbernya
  ═══════════════════════════════════════════════════════════════════════

  KELUHAN PEMILIK TOKO (verbatim):
    "audit satu satu berita yg udh km buat aku mendapati bbrp foto di berita
     ga sesuai dengan judul dan isi berita"

  PRINSIP
    Satu-satunya foto yang PASTI berkaitan dengan isi berita adalah gambar
    fitur (og:image / twitter:image / image JSON-LD) dari artikel sumber
    yang berita itu diolah darinya. Penulis artikel aslinya sendiri yang
    memilih gambar itu untuk isi itu.

    Jadi audit ini TIDAK menebak dari kata judul. Untuk tiap berita yang
    punya `image_source_url`, ambil gambar fitur halaman sumber, bandingkan
    sidik jari SHA-1 dengan foto yang sekarang dipakai:
      - SAMA  -> foto sudah benar, tidak disentuh
      - BEDA  -> foto diganti dengan gambar fitur sumber (dedupe antar berita)
      - GAGAL -> dibiarkan, dicatat untuk diperiksa manusia

  ANTI FOTO KEMBAR
    Semua berkas di folder images dihitung sidik jarinya. Gambar yang sudah
    dipakai berita lain tidak dipasang dua kali.

  BISA DILANJUTKAN
    Progres disimpan di audit-foto-progres.json; menjalankan ulang melewati
    berita yang sudah diaudit.

  PEMAKAIAN (di server)
    node editorial/audit-foto-cocok.js uji          # 20 berita pertama
    node editorial/audit-foto-cocok.js              # semua
    node editorial/audit-foto-cocok.js ulang        # abaikan progres
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const crypto = require("crypto");
const sb = require("../config/db");

const MODE = process.argv[2] || "";
const UJI = MODE === "uji";
const ULANG = MODE === "ulang";

const FOLDER = path.resolve(__dirname, "..", "..", "nexshop-frontend", "images");
const BERKAS_PROGRES = path.resolve(__dirname, "audit-foto-progres.json");
const BERKAS_LAPORAN = path.resolve(__dirname, "laporan-audit-foto.json");
const JEDA = 350;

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

/* Gambar fitur dari HTML artikel sumber. */
function gambarFitur(html) {
    const pola = [
        /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i,
        /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/i,
        /<meta[^>]+name=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i,
        /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image(?::src)?["']/i,
        /"image"\s*:\s*\{?\s*"url"\s*:\s*"([^"]+)"/i,
        /<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i
    ];
    for (const p of pola) {
        const m = html.match(p);
        if (m && m[1]) {
            const u = m[1].replace(/&amp;/g, "&").replace(/\\\//g, "/").trim();
            if (/^https?:\/\//i.test(u) && /\.(jpe?g|png|webp|gif)/i.test(u.split("?")[0])) return u;
        }
    }
    return null;
}

const namaAman = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 70);

(async () => {
    console.log(`\n  ═══ AUDIT FOTO ${UJI ? "(UJI 20)" : "(SEMUA)"} ═══\n`);

    let progres = {};
    if (!ULANG && fs.existsSync(BERKAS_PROGRES)) {
        try { progres = JSON.parse(fs.readFileSync(BERKAS_PROGRES, "utf8")); } catch (_) { progres = {}; }
    }
    const sudah = new Set(Object.keys(progres).map(Number));

    const { data: artikel } = await sb
        .from("news_articles")
        .select("id,title,slug,image_url,image_source_url,image_credit")
        .eq("status", "published")
        .not("image_source_url", "is", null)
        .order("id", { ascending: true });

    const antre = (artikel || []).filter((a) => ULANG || !sudah.has(a.id));
    const kerja = UJI ? antre.slice(0, 20) : antre;

    console.log(`  punya tautan sumber : ${(artikel || []).length}`);
    console.log(`  sudah diaudit       : ${sudah.size}`);
    console.log(`  diproses sekarang   : ${kerja.length}\n`);

    const sidik = kumpulkanSidik();
    let cocok = 0, diganti = 0, gagal = 0, tanpaFoto = 0;
    const laporan = [];

    for (const a of kerja) {
        const hasil = { id: a.id, judul: a.title, status: "", keterangan: "" };
        try {
            let html;
            try { html = (await ambil(a.image_source_url)).toString("utf8"); }
            catch (e) { throw new Error("sumber tak terbuka: " + e.message.slice(0, 30)); }

            const urlGambar = gambarFitur(html);
            if (!urlGambar) throw new Error("sumber tidak punya gambar fitur");

            let buf;
            try { buf = await ambil(urlGambar); }
            catch (e) { throw new Error("gambar gagal diunduh: " + e.message.slice(0, 30)); }
            if (!buf || buf.length < 12000) throw new Error("gambar terlalu kecil");

            const s = sha1Buf(buf);

            // Foto sekarang sudah sama dengan gambar fitur sumber?
            let sidikSekarang = null;
            if (a.image_url && a.image_url.startsWith("/images/")) {
                const j = path.join(FOLDER, path.basename(a.image_url));
                if (fs.existsSync(j)) sidikSekarang = sha1Buf(fs.readFileSync(j));
            }
            if (sidikSekarang && sidikSekarang === s) {
                cocok += 1;
                hasil.status = "cocok";
                hasil.keterangan = "foto sudah gambar fitur sumber";
            } else if (sidik.has(s) && sidik.get(s) !== (a.image_url || "").split("/").pop()) {
                // gambar sudah dipakai berita lain
                hasil.status = "kembar";
                hasil.keterangan = "gambar fitur sumber sudah dipakai: " + sidik.get(s);
                gagal += 1;
            } else if (UJI) {
                hasil.status = "akan diganti";
                hasil.keterangan = urlGambar.slice(0, 90);
                diganti += 1;
            } else {
                let host = "sumber";
                try { host = new URL(a.image_source_url).hostname.replace("www.", ""); } catch (_) {}
                const nama = "audit-" + String(a.id) + "-" + namaAman(a.slug).slice(0, 40) + ".jpg";
                fs.writeFileSync(path.join(FOLDER, nama), buf);
                sidik.set(s, nama);

                const { error } = await sb.from("news_articles").update({
                    image_url: `/images/${nama}`,
                    image_alt: a.title,
                    image_credit: `Foto: ${host} — diolah NexShop Editorial`,
                    updated_at: new Date().toISOString()
                }).eq("id", a.id);

                if (error) throw new Error("gagal simpan: " + error.message.slice(0, 30));
                diganti += 1;
                hasil.status = "diganti";
                hasil.keterangan = nama + " <- " + host;
            }
        } catch (e) {
            gagal += 1;
            hasil.status = "gagal";
            hasil.keterangan = e.message;
            if (String(e.message).includes("tidak punya gambar fitur")) tanpaFoto += 1;
        }

        laporan.push(hasil);
        progres[a.id] = hasil.status;
        if (!UJI) fs.writeFileSync(BERKAS_PROGRES, JSON.stringify(progres));
        if (UJI) console.log(`    [${a.id}] ${hasil.status.padEnd(12)} ${String(a.title).slice(0, 44)} — ${hasil.keterangan.slice(0, 60)}`);

        await new Promise((r) => setTimeout(r, JEDA));
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`    sudah cocok  : ${cocok}`);
    console.log(`    diganti      : ${diganti}`);
    console.log(`    gagal/kembar : ${gagal}`);
    if (tanpaFoto) console.log(`    sumber tanpa gambar fitur: ${tanpaFoto}`);
    console.log(`    laporan      : ${BERKAS_LAPORAN}\n`);

    try {
        let semua = [];
        if (fs.existsSync(BERKAS_LAPORAN)) semua = JSON.parse(fs.readFileSync(BERKAS_LAPORAN, "utf8"));
        const peta = new Map(semua.map((x) => [x.id, x]));
        laporan.forEach((x) => peta.set(x.id, x));
        fs.writeFileSync(BERKAS_LAPORAN, JSON.stringify([...peta.values()], null, 1));
    } catch (_) {}

    if (!UJI) {
        const { count } = await sb.from("news_articles").select("id", { count: "exact", head: true }).is("image_url", null).eq("status", "published");
        console.log(`  sisa tanpa foto: ${count}\n`);
    }
})().catch((e) => console.log("  ❌ " + e.message));
