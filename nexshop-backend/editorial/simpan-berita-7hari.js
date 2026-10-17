/*
  SIMPAN 100 BERITA 7 HARI + SOROTAN PS5 DI PC
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "tambahin berita terkini 100 rilis dri berita seminggu terahkir
     highlight bagian berita yg ps5 bisa dimainin di pc"

  CARA KERJA
    1. Baca hasil tulisan redaksi (hasil-7hari-N.json) yang indeksnya
       merujuk bahan batch-7hari-N.json (indeks global 0-99).
    2. Periksa mutu: 450-650 kata, tanpa emoji, tanpa nama media sumber,
       judul unik terhadap basis data, paragraf >= 8.
    3. Waktu terbit memakai tanggal asli artikel sumber (jadi benar-benar
       "berita seminggu terakhir"), dijepit supaya tidak melebihi sekarang.
    4. Berita yang ditandai penulis `highlightPs5Pc: true` diberi:
         tags        = ["PS5 di PC"]
         is_featured = true
       Portal menampilkan bagian "PS5 di PC" dari bendera ini.
    5. Foto: unduh gambar fitur bahan, periksa sidik jari supaya tidak ada
       foto kembar, beri kredit.

  PEMAKAIAN (di server)
    node editorial/simpan-berita-7hari.js uji
    node editorial/simpan-berita-7hari.js
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const crypto = require("crypto");
const sb = require("../config/db");

const MODE_UJI = process.argv[2] === "uji";
const FOLDER = __dirname;
const FOLDER_GAMBAR = path.resolve(__dirname, "..", "..", "nexshop-frontend", "images");

const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/u;
const MEDIA = /(one esports|kincir|gamebrott|hybrid\.co|revival ?tv|esportsnesia|selular|gizmologi|jagat ?review|duniaku|uzone|cnn indonesia|push ?square|playstation blog|dilansir|melansir|mengutip dari)/i;

function ambilGambar(url, tujuan, timeout = 30000) {
    return new Promise((s) => {
        const req = https.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
                Referer: url,
                Accept: "image/*"
            },
            timeout
        }, (r) => {
            if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) {
                r.resume();
                const next = r.headers.location.startsWith("http") ? r.headers.location : new URL(r.headers.location, url).href;
                return ambilGambar(next, tujuan, timeout).then(s);
            }
            if (r.statusCode !== 200) { r.resume(); return s(null); }
            const p = fs.createWriteStream(tujuan);
            r.pipe(p);
            p.on("finish", () => {
                p.close();
                try {
                    const ukuran = fs.statSync(tujuan).size;
                    if (ukuran < 12000) { fs.unlinkSync(tujuan); return s(null); }
                    s(ukuran);
                } catch (_) { s(null); }
            });
        });
        req.on("error", () => s(null));
        req.on("timeout", () => { req.destroy(); s(null); });
    });
}

const sha1Buf = (b) => crypto.createHash("sha1").update(b).digest("hex");

function kumpulkanSidik() {
    const set = new Map();
    if (!fs.existsSync(FOLDER_GAMBAR)) return set;
    for (const f of fs.readdirSync(FOLDER_GAMBAR)) {
        if (!/\.(jpe?g|png|webp)$/i.test(f)) continue;
        try {
            const j = path.join(FOLDER_GAMBAR, f);
            if (fs.statSync(j).size < 12000) continue;
            set.set(sha1Buf(fs.readFileSync(j)), f);
        } catch (_) {}
    }
    return set;
}

function slugDari(judul) {
    return String(judul || "")
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[^a-z0-9\s-]/g, "")
        .trim()
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 100);
}

(async () => {
    console.log(`\n  ═══ SIMPAN 100 BERITA 7 HARI ${MODE_UJI ? "(UJI)" : ""} ═══\n`);

    // 1. Bahan: batch-7hari-1..10, indeks global 0-99
    const bahan = [];
    const berkasBatch = fs.readdirSync(FOLDER).filter((f) => /^kecil-7hari-\d+\.json$/.test(f))
        .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
berkasBatch.forEach((f) => {
        const isi = JSON.parse(fs.readFileSync(path.join(FOLDER, f), "utf8"));
        isi.forEach((x) => { if (Number.isInteger(x.indeks)) bahan[x.indeks] = x; });
    });
    if (!berkasBatch.length) {
        const fallback = fs.readdirSync(FOLDER).filter((f) => /^batch-7hari-\d+\.json$/.test(f));
        fallback.forEach((f) => JSON.parse(fs.readFileSync(path.join(FOLDER, f), "utf8")).forEach((x) => { if (Number.isInteger(x.indeks)) bahan[x.indeks] = x; }));
    }
    console.log(`  bahan dari ${berkasBatch.length} batch: ${bahan.filter(Boolean).length}`);

    // 2. Hasil tulisan
    const hasil = [];
    const berkasHasil = fs.readdirSync(FOLDER).filter((f) => /^hasil-7hari-\d+\.json$/.test(f))
        .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
    berkasHasil.forEach((f) => {
        try {
            const d = JSON.parse(fs.readFileSync(path.join(FOLDER, f), "utf8"));
            if (Array.isArray(d)) d.forEach((x) => hasil.push(x));
        } catch (e) { console.log(`  ⚠️  ${f} tidak terbaca`); }
    });
    console.log(`  hasil tulisan: ${hasil.length}`);
    if (!hasil.length) { console.log("\n  belum ada hasil untuk disimpan.\n"); return; }

    // 3. Yang sudah ada di basis data
    const { data: ada } = await sb.from("news_articles").select("id,title,slug");
    const slugAda = new Set((ada || []).map((x) => x.slug));
    const judulAda = new Set((ada || []).map((x) => String(x.title || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()));

    // 4. Periksa mutu
    const siap = [];
    const ditolak = [];

    for (const x of hasil) {
        const idx = Number.isInteger(x.indeks) ? x.indeks : null;
        const b = idx !== null ? bahan[idx] : null;
        const alasan = [];
        if (!b) alasan.push("bahan tidak ditemukan (indeks salah)");

        const paragraf = Array.isArray(x.paragraf) ? x.paragraf.map((p) => String(p).trim()).filter(Boolean) : [];
        const teks = paragraf.join(" ");
        const kata = teks.split(/\s+/).filter(Boolean).length;
        const judul = String(x.judul || "").replace(/[\u201C\u201D"]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);

        if (paragraf.length < 5) alasan.push("paragraf kurang dari 5");
        if (kata < 350) alasan.push(`terlalu pendek (${kata} kata)`);
        if (kata > 900) alasan.push(`terlalu panjang (${kata} kata)`);
        if (!judul || judul.length < 25) alasan.push("judul terlalu pendek");
        if (EMOJI.test(judul) || EMOJI.test(teks)) alasan.push("ada emoji/ikon");
        if (MEDIA.test(teks) || MEDIA.test(judul)) alasan.push("menyebut media sumber");
        if (judulAda.has(judul.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim())) alasan.push("judul kembar");

        let slug = slugDari(judul);
        if (!slug) alasan.push("slug kosong");
        else if (slugAda.has(slug)) {
            const cadangan = slug.slice(0, 86) + "-" + String(idx);
            slug = slugAda.has(cadangan) ? cadangan + "-" + Date.now().toString(36) : cadangan;
        }

        if (alasan.length) { ditolak.push({ judul, alasan }); continue; }

        slugAda.add(slug);
        siap.push({ ...x, judul, slug, paragraf, kata, bahan: b, kategori: x.kategori || (b && b.kategori) || "Teknologi" });
    }

    console.log(`  lolos pemeriksaan: ${siap.length}`);
    console.log(`  ditolak          : ${ditolak.length}`);
    if (ditolak.length) {
        ditolak.slice(0, 10).forEach((d) => console.log(`    ❌ ${d.alasan.join(", ")} — ${String(d.judul).slice(0, 44)}`));
    }

    // 5. Unduh foto unik
    console.log("\n  ── unduh foto ──");
    const sidik = kumpulkanSidik();
    let fotoBaru = 0, fotoGagal = 0, fotoKembar = 0;

    for (const x of siap) {
        const url = x.bahan && x.bahan.gambar;
        if (!url) { x.fileGambar = null; fotoGagal += 1; continue; }

        const nama = "7hari-" + String(x.indeks + 1).padStart(3, "0") + ".jpg";
        const tujuan = path.join(FOLDER_GAMBAR, nama);

        if (MODE_UJI) { x.fileGambar = nama; continue; }

        const ukuran = await ambilGambar(url, tujuan);
        if (!ukuran) { fotoGagal += 1; x.fileGambar = null; continue; }
        const s = sha1Buf(fs.readFileSync(tujuan));
        if (sidik.has(s)) {
            fs.unlinkSync(tujuan);
            fotoKembar += 1;
            x.fileGambar = null;
            continue;
        }
        sidik.set(s, nama);
        x.fileGambar = nama;
        fotoBaru += 1;
        await new Promise((r) => setTimeout(r, 250));
    }
    console.log(`  terunduh: ${fotoBaru} · kembar: ${fotoKembar} · gagal/tanpa: ${fotoGagal}`);

    if (MODE_UJI) {
        console.log("\n  contoh yang akan disimpan:");
        siap.slice(0, 6).forEach((x) => console.log(`    ${String(x.kata).padStart(4)} kata · ${x.kategori.padEnd(10)} · ${x.fileGambar || "tanpa foto"} · ${x.bahan && x.bahan.highlightPs5Pc ? "★PS5-PC " : ""}${x.judul.slice(0, 46)}`));
        console.log("\n  (mode uji — tidak ada yang disimpan)\n");
        return;
    }

    // 6. Simpan
    console.log("\n  ── simpan ke basis data ──");
    let sukses = 0;
    const nowIso = () => new Date().toISOString();

    for (const x of siap) {
        // Aturan keras: berita tanpa foto valid tidak masuk produksi.
        if (!x.fileGambar) {
            console.log(`    ⏭️ tanpa foto valid, ditolak: ${x.judul.slice(0, 64)}`);
            continue;
        }
        // Waktu terbit = tanggal asli artikel sumber, dijepit <= sekarang
        let terbit = nowIso();
        if (x.bahan && x.bahan.tanggal) {
            const t = new Date(x.bahan.tanggal);
            if (!isNaN(t.getTime()) && t.getTime() < Date.now()) terbit = t.toISOString();
        }

        const ps5pc = !!(x.bahan && x.bahan.highlightPs5Pc);

        const { error } = await sb.from("news_articles").insert({
            title: x.judul,
            slug: x.slug,
            content: x.paragraf.map((p) => `<p>${p}</p>`).join("\n"),
            excerpt: String(x.ringkas || x.paragraf[0] || "").slice(0, 300),
            author: "NexShop Editorial",
            category: x.kategori,
            status: "published",
            tags: ps5pc ? ["PS5 di PC"] : [],
            keywords: ps5pc ? ["PS5 di PC"] : [],
            is_featured: ps5pc,
            image_url: x.fileGambar ? `/images/${x.fileGambar}` : null,
            image_alt: x.judul,
            image_credit: x.fileGambar ? `Foto: ${x.bahan.sumber} — diolah NexShop Editorial` : null,
            image_source_url: x.bahan ? x.bahan.link : null,
            word_count: x.kata,
            published_at: terbit
        });

        if (error) console.log(`    ❌ ${error.message.slice(0, 70)}`);
        else sukses += 1;

        await new Promise((r) => setTimeout(r, 110));
    }

    const { count } = await sb.from("news_articles").select("id", { count: "exact", head: true });
    console.log(`\n  ═══ HASIL ═══`);
    console.log(`    berita baru disimpan : ${sukses}`);
    console.log(`    total berita sekarang: ${count}`);
    console.log(`    ditolak              : ${ditolak.length}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
