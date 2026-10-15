/*
  SIMPAN 100 BERITA BARU (hasil tulisan redaksi) + FOTO
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "tambah 100 berita lagi ... banyakin mpl id"
    "foto hanya penmdukung ... gambarnya wajib berkaitan dengan isi berita
     jika pakai foto gunakan credit"
    "sama foto berita gabole ada foto yg sama di berita yg beda"

  CARA KERJA
    1. Baca hasil tulisan (berkas hasil-baru-*.json)
    2. Cocokkan tiap tulisan dengan bahannya lewat nomor indeks pada berkas
       batch-baru-*.json (di situ tersimpan tautan gambar fitur + sumbernya)
    3. Unduh gambar fitur itu ke /images/berita-baru-NN.jpg
       - gambar diambil dari artikel sumbernya sendiri, jadi dijamin
         berkaitan dengan isi berita (bukan gambar asal comot)
       - setiap berkas diperiksa sidik jarinya (sha1) supaya TIDAK ADA
         foto yang kembar, baik dengan foto berita lama maupun antar berita
         baru
    4. Simpan berita: penulis wajib "NexShop Editorial", kredit foto
       dituliskan, tautan sumber disimpan

  PEMAKAIAN (di server)
    node editorial/simpan-berita-baru.js uji      # periksa tanpa menyimpan
    node editorial/simpan-berita-baru.js          # unduh + simpan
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
const MEDIA = /(one esports|kincir|gamebrott|hybrid\.co|revival ?tv|esportsnesia|selular|gizmologi|jagat ?review|dilansir|melansir|mengutip dari|duniaku|uzone)/i;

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
                    if (ukuran < 12000) { fs.unlinkSync(tujuan); return s(null); }   // gambar terlalu kecil = ikon/rusak
                    s(ukuran);
                } catch (_) { s(null); }
            });
        });
        req.on("error", () => s(null));
        req.on("timeout", () => { req.destroy(); s(null); });
    });
}

function sha1(berkas) {
    return crypto.createHash("sha1").update(fs.readFileSync(berkas)).digest("hex");
}

/* Semua gambar yang sudah ada di situs — supaya tidak ada foto kembar */
function sidikGambarLama() {
    const set = new Map();
    const folder = FOLDER_GAMBAR;
    if (!fs.existsSync(folder)) return set;
    for (const f of fs.readdirSync(folder)) {
        if (!/\.(jpe?g|png|webp)$/i.test(f)) continue;
        try {
            const j = path.join(folder, f);
            if (fs.statSync(j).size < 12000) continue;
            set.set(sha1(j), f);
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
    console.log(`\n  ═══ SIMPAN BERITA BARU ${MODE_UJI ? "(UJI — tidak disimpan)" : ""} ═══\n`);

    // 1. Kumpulkan bahan dari semua batch (indeks global = nomor batch x 10 + indeks)
    const bahan = [];
    const berkasBatch = fs.readdirSync(FOLDER).filter((f) => /^batch-baru-\d+\.json$/.test(f))
        .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
    berkasBatch.forEach((f) => {
        const nomorBatch = Number(f.match(/\d+/)[0]);
        const isi = JSON.parse(fs.readFileSync(path.join(FOLDER, f), "utf8"));
        isi.forEach((x, i) => {
            bahan[(nomorBatch - 1) * 10 + i] = { ...x, batch: nomorBatch, indeksLokal: i };
        });
    });
    console.log(`  bahan dari ${berkasBatch.length} batch: ${bahan.filter(Boolean).length}`);

    // 2. Kumpulkan hasil tulisan
    const hasil = [];
    /* Dua sumber hasil:
         hasil-baru-gabung.json  -> hasil semua batch dengan indeks global yang
                                    sudah diperbaiki (dipakai lebih dulu)
         hasil-baru-<n>.json     -> berkas batch tunggal (kalau ada yang belum
                                    masuk ke berkas gabungan)
       Menggabungkan keduanya dan membuang duplikat berdasarkan indeks. */
    const sudahAda = new Set();

    const berkasGabung = path.join(FOLDER, "hasil-baru-gabung.json");
    if (fs.existsSync(berkasGabung)) {
        try {
            const d = JSON.parse(fs.readFileSync(berkasGabung, "utf8"));
            if (Array.isArray(d)) {
                d.forEach((x) => {
                    if (x && Number.isInteger(x.indeks)) { hasil.push(x); sudahAda.add(x.indeks); }
                });
            }
            console.log(`  hasil gabungan: ${sudahAda.size} entri`);
        } catch (e) {
            console.log(`  ⚠️  hasil-baru-gabung.json tidak terbaca`);
        }
    }

    const berkasHasil = fs.readdirSync(FOLDER).filter((f) => /^hasil-baru-\d+\.json$/.test(f))
        .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
    berkasHasil.forEach((f) => {
        const nomorBatch = Number(f.match(/\d+/)[0]);
        try {
            const d = JSON.parse(fs.readFileSync(path.join(FOLDER, f), "utf8"));
            if (!Array.isArray(d)) return;
            d.forEach((x) => {
                if (!x || !Number.isInteger(x.indeks)) return;
                const g = (nomorBatch - 1) * 10 + x.indeks;   // indeks global
                if (sudahAda.has(g)) return;
                sudahAda.add(g);
                hasil.push({ ...x, indeks: g });
            });
        } catch (e) {
            console.log(`  ⚠️  ${f} tidak terbaca`);
        }
    });
    console.log(`  hasil tulisan: ${hasil.length}`);

    if (!hasil.length) { console.log("\n  belum ada hasil untuk disimpan.\n"); return; }

    // 3. Judul & slug yang sudah dipakai
    const { data: ada } = await sb.from("news_articles").select("id,title,slug,image_url");
    const slugAda = new Set((ada || []).map((x) => x.slug));
    const judulAda = new Set((ada || []).map((x) => String(x.title || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()));

    // 4. Periksa mutu tiap tulisan
    const siap = [];
    const ditolak = [];
    const dipakai = [];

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

        /* Judul kembar diperiksa HANYA terhadap berita yang sudah ada di
           basis data. Sebelumnya himpunan judul ikut ditambahi hasil batch
           ini sendiri, sehingga saat batch dijalankan ulang seluruh isinya
           saling dianggap kembar dan 55 berita yang sebenarnya sehat
           ditolak. Yang benar: satu batch berisi judul unik, dan
           dibandingkan dengan isi portal. */
        if (judulAda.has(judul.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim())) alasan.push("judul kembar");

        /* Slug: kalau sudah dipakai, tambahkan penanda batch supaya unik.
           Tidak menjadikannya alasan penolakan -- slug yang bentrok bisa
           diselesaikan mesin, tidak perlu membuang tulisannya. */
        let slug = slugDari(judul);
        if (!slug) { alasan.push("slug kosong"); }
        else if (slugAda.has(slug)) {
            const cadangan = slug.slice(0, 86) + "-" + String(x.indeks);
            slug = slugAda.has(cadangan) ? cadangan + "-" + Date.now().toString(36) : cadangan;
        }

        if (alasan.length) { ditolak.push({ judul, alasan }); continue; }

        slugAda.add(slug);
        siap.push({ ...x, judul, slug, paragraf, kata, bahan: b, kategori: x.kategori || (b && b.kategori) || "Esports" });
    }

    console.log(`  lolos pemeriksaan: ${siap.length}`);
    console.log(`  ditolak          : ${ditolak.length}`);
    if (ditolak.length) {
        /* Dikelompokkan per alasan: 55 baris "❌" berturut-turut tidak
           memberi tahu apa pun. Yang berguna adalah berapa yang gagal
           karena hal apa, supaya perbaikannya terarah. */
        const perAlasan = {};
        ditolak.forEach((d) => d.alasan.forEach((a) => {
            const kunci = a.replace(/\(.*\)/, "(...)").replace(/\d+/g, "N");
            perAlasan[kunci] = (perAlasan[kunci] || 0) + 1;
        }));
        console.log("\n  alasan penolakan:");
        Object.entries(perAlasan).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => {
            console.log(`    ${String(v).padStart(3)}  ${k}`);
        });
        console.log("\n  10 penolakan pertama:");
        ditolak.slice(0, 10).forEach((d) => console.log(`    [${String(d.judul).slice(0, 40)}] ${d.alasan.join(", ")}`));
    }

    // 5. Unduh gambar unik
    console.log("\n  ── unduh gambar ──");
    const sidik = sidikGambarLama();
    console.log(`  gambar lama diperiksa: ${sidik.size} berkas`);

    let gambarBaru = 0, gambarGagal = 0, gambarKembar = 0;
    const tanpaGambar = [];

    for (const x of siap) {
        const urlGambar = x.bahan && x.bahan.gambar;
        if (!urlGambar) { x.fileGambar = null; gambarGagal += 1; tanpaGambar.push(x.judul); continue; }

        const nama = "berita-baru-" + String(x.indeks + 1).padStart(3, "0") + ".jpg";
        const tujuan = path.join(FOLDER_GAMBAR, nama);

        if (fs.existsSync(tujuan)) {
            try {
                const s = sha1(tujuan);
                if (sidik.has(s)) { gambarKembar += 1; x.fileGambar = null; continue; }
                sidik.set(s, nama); x.fileGambar = nama; continue;
            } catch (_) {}
        }

        if (MODE_UJI) { x.fileGambar = nama; continue; }

        const ukuran = await ambilGambar(urlGambar, tujuan);
        if (!ukuran) { gambarGagal += 1; x.fileGambar = null; tanpaGambar.push(x.judul); continue; }

        const s = sha1(tujuan);
        if (sidik.has(s)) {
            fs.unlinkSync(tujuan);
            gambarKembar += 1;
            x.fileGambar = null;
            continue;
        }
        sidik.set(s, nama);
        x.fileGambar = nama;
        gambarBaru += 1;
        await new Promise((r) => setTimeout(r, 250));
    }

    console.log(`  terunduh: ${gambarBaru} · kembar dibuang: ${gambarKembar} · gagal/tanpa gambar: ${gambarGagal}`);
    if (tanpaGambar.length) {
        console.log(`  tanpa foto (${tanpaGambar.length}): ${tanpaGambar.slice(0, 3).map((t) => t.slice(0, 34)).join(" | ")}`);
    }

    if (MODE_UJI) {
        console.log("\n  contoh yang akan disimpan:");
        siap.slice(0, 5).forEach((x) => console.log(`    ${String(x.kata).padStart(4)} kata · ${x.kategori.padEnd(10)} · ${x.fileGambar || "tanpa foto"} · ${x.judul.slice(0, 46)}`));
        console.log("\n  (mode uji — tidak ada yang disimpan)\n");
        return;
    }

    // 6. Simpan
    console.log("\n  ── simpan ke basis data ──");
    let sukses = 0;
    const dasar = Date.now();

    for (let i = 0; i < siap.length; i += 1) {
        const x = siap[i];
        // Sebar waktu terbit supaya tidak menumpuk di satu jam
        const terbit = new Date(dasar - (i + 1) * 47 * 60 * 1000).toISOString();

        const { error } = await sb.from("news_articles").insert({
            title: x.judul,
            slug: x.slug,
            content: x.paragraf.map((p) => `<p>${p}</p>`).join("\n"),
            excerpt: String(x.ringkas || x.paragraf[0] || "").slice(0, 300),
            author: "NexShop Editorial",
            category: x.kategori,
            status: "published",
            image_url: x.fileGambar ? `/images/${x.fileGambar}` : null,
            image_alt: x.judul,
            image_credit: x.fileGambar
                ? `Foto: ${x.bahan.sumber} — diolah NexShop Editorial`
                : null,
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
