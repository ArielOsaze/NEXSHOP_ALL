/*
  AMBIL GAMBAR LEWAT WORDPRESS REST API (PALING ANDAL)
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "tambah 100 berita original tentang mpl khususnya match rrq onic dan
     match lainnya judul click bait"

  MASALAH CARA-CARA SEBELUMNYA:
    - RSS feed  : hanya 10 artikel terbaru, artikel lama sudah keluar
    - Chrome 1-per-1 : 70 detik/halaman (Esportsnesia pakai networkidle2
                       yang tidak pernah tercapai)
    - Esportsnesia  : memblokir akses otomatis ("Security Check Required")
    - Wikimedia     : tidak ada foto MLBB

  CARA INI (WordPress REST API) -- PALING ANDAL:
    /wp-json/wp/v2/posts?per_page=100&_embed

    Satu permintaan HTTP mengembalikan sampai 100 artikel SEKALIGUS,
    lengkap dengan:
      - title.rendered          (judul)
      - _embedded['wp:featuredmedia'][0].source_url  (GAMBAR FITUR!)
      - link                    (URL artikel)

    Jadi 100 berita butuh ~1-2 permintaan saja, bukan 100. Dan gambar
    fiturnya PASTI berkaitan karena itu gambar yang dipilih penulis
    artikelnya.

  PEMAKAIAN
    node tmp/ambil-via-api.js
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

const BAHAN = path.resolve(__dirname, "..", "nexshop-backend", "editorial", "bahan-100.json");
const KELUAR = path.resolve(__dirname, "..", "nexshop-frontend", "images");
const HASIL = path.resolve(__dirname, "hasil-100.json");

// Situs WordPress yang REST API-nya terbuka
const SITUS = [
    { nama: "Revival TV", dasar: "https://revivaltv.id" }
];

function ambil(url) {
    return new Promise((selesai, gagal) => {
        const mod = url.startsWith("https") ? https : http;
        const req = mod.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
                "Accept": "application/json"
            },
            timeout: 35000
        }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume(); return ambil(res.headers.location).then(selesai).catch(gagal);
            }
            if (res.statusCode !== 200) { res.resume(); return gagal(new Error("HTTP " + res.statusCode)); }
            let d = "";
            res.setEncoding("utf8");
            res.on("data", (c) => { d += c; });
            res.on("end", () => selesai(d));
        });
        req.on("error", gagal);
        req.on("timeout", () => { req.destroy(); gagal(new Error("timeout")); });
    });
}

function unduh(url, tujuan) {
    return new Promise((selesai) => {
        const mod = url.startsWith("https") ? https : http;
        const req = mod.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
                "Referer": url
            },
            timeout: 30000
        }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume(); return unduh(res.headers.location, tujuan).then(selesai);
            }
            if (res.statusCode !== 200) { res.resume(); return selesai(-1); }
            const p = fs.createWriteStream(tujuan);
            res.pipe(p);
            p.on("finish", () => { p.close(); selesai(fs.statSync(tujuan).size); });
        });
        req.on("error", () => selesai(-1));
        req.on("timeout", () => { req.destroy(); selesai(-1); });
    });
}

// Normalkan judul supaya bisa dicocokkan (kode HTML -> karakter, tanda baca seragam)
function kunciJudul(judul) {
    return String(judul || "")
        .replace(/<[^>]+>/g, "")
        .replace(/&#8211;|&#8212;|&ndash;|&mdash;/g, "-")
        .replace(/&#8217;|&rsquo;/g, "'")
        .replace(/&#8216;|&lsquo;/g, "'")
        .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
        .replace(/&amp;/g, "&")
        .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(parseInt(n, 10)))
        .replace(/&nbsp;/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase()
        .replace(/[\u2010-\u2015\u2212]/g, "-")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}

(async () => {
    const bahan = JSON.parse(fs.readFileSync(BAHAN, "utf8"));
    let hasil = [];
    if (fs.existsSync(HASIL)) {
        try { hasil = JSON.parse(fs.readFileSync(HASIL, "utf8")); } catch (e) { hasil = []; }
    }
    const sudahOk = new Set(hasil.filter((x) => x.status === "ok").map((x) => x.judul));

    console.log(`\n  ═══ AMBIL GAMBAR VIA WORDPRESS REST API ═══\n`);
    console.log(`  sudah punya gambar: ${sudahOk.size} dari ${bahan.length}\n`);

    // ── Kumpulkan peta judul -> gambar dari REST API ───────────────────
    const peta = new Map();

    for (const s of SITUS) {
        for (let halaman = 1; halaman <= 10; halaman++) {
            const url = `${s.dasar}/wp-json/wp/v2/posts?per_page=100&page=${halaman}&_embed`;
            try {
                const raw = await ambil(url);
                const posts = JSON.parse(raw);
                if (!Array.isArray(posts) || !posts.length) break;

                let dapat = 0;
                for (const a of posts) {
                    const judul = (a.title && a.title.rendered) || "";
                    if (!judul) continue;

                    const media = a._embedded && a._embedded["wp:featuredmedia"] && a._embedded["wp:featuredmedia"][0];
                    let g = null;
                    if (media) {
                        g = media.source_url
                            || (media.media_details && media.media_details.sizes
                                && (media.media_details.sizes.full || media.media_details.sizes.large)
                                && (media.media_details.sizes.full || media.media_details.sizes.large).source_url);
                    }
                    if (g) {
                        peta.set(kunciJudul(judul), g);
                        dapat++;
                    }
                }
                console.log(`  ${s.nama} halaman ${halaman}: ${posts.length} artikel, ${dapat} punya gambar`);
                if (posts.length < 100) break;
            } catch (e) {
                console.log(`  ${s.nama} halaman ${halaman}: ❌ ${e.message.slice(0, 34)}`);
                break;
            }
            await new Promise((r) => setTimeout(r, 500));
        }
    }

    console.log(`\n  TOTAL judul dengan gambar: ${peta.size}\n`);

    // ── Pasang ke berita ──────────────────────────────────────────────
    const perlu = bahan
        .map((b, i) => ({ ...b, nomor: String(i + 1).padStart(3, "0") }))
        .filter((b) => !sudahOk.has(b.judul));

    let ok = 0, gagal = 0;

    for (const b of perlu) {
        const urlGambar = peta.get(kunciJudul(b.judul));

        if (!urlGambar) {
            gagal++;
            hasil.push({ judul: b.judul, status: "tanpa-gambar", sumber: b.sumber, sumberUrl: b.url });
            continue;
        }

        const namaBaru = `mplx-${b.nomor}.jpg`;
        const tujuan = path.join(KELUAR, namaBaru);
        const ukuran = await unduh(urlGambar, tujuan);

        if (ukuran > 8000) {
            ok++;
            console.log(`  ${b.nomor} ✅ ${namaBaru} (${ukuran})  ${b.judul.slice(0, 44)}`);
            hasil.push({ judul: b.judul, status: "ok", gambarBaru: namaBaru, urlGambar, sumber: b.sumber, sumberUrl: b.url });
        } else {
            try { fs.unlinkSync(tujuan); } catch (e) {}
            gagal++;
            hasil.push({ judul: b.judul, status: "gagal-unduh", sumber: b.sumber, sumberUrl: b.url });
        }

        if ((ok + gagal) % 15 === 0) fs.writeFileSync(HASIL, JSON.stringify(hasil, null, 2), "utf8");
    }

    fs.writeFileSync(HASIL, JSON.stringify(hasil, null, 2), "utf8");

    const totalOk = hasil.filter((x) => x.status === "ok").length;
    console.log(`\n  putaran ini: berhasil ${ok} | gagal ${gagal}`);
    console.log(`  TOTAL gambar siap: ${totalOk} dari ${bahan.length}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
