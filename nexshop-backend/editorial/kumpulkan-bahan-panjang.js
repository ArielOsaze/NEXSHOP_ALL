/*
  KUMPULKAN BAHAN BERITA PANJANG
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "lanjut tambahkan lagi berita up to 500 banyakin berita seputer ml dan
     mpl berita wajib isinya layaknya berita"
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang koreksi
     smua berita yg km buat sblmnya dan pake format terbaru yg wajib
     layaknya berita yg panjang boleh ada dua foto atau lebih wajib layak
     berita profesional"

  MASALAH SEBELUMNYA: bahan diambil dari ringkasan RSS yang hanya 100-200
  karakter, sehingga berita yang dihasilkan pendek. Sekarang setiap bahan
  diambil dari ISI PENUH artikel aslinya (rata-rata 3.000+ karakter).

  YANG DIKUMPULKAN per berita:
    - judul asli
    - nama media + tautan asli (untuk kredit dan verifikasi)
    - isi penuh yang sudah dibersihkan (paragraf demi paragraf)
    - kategori

  Hasilnya ditulis bertahap ke beberapa berkas supaya:
    - tidak kehabisan ingatan kalau beritanya banyak
    - bisa diperiksa sambil jalan
    - kalau terputus, yang sudah selesai tidak hilang
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");
const libIsi = require("./lib-isi-artikel.js");

const KELUAR = path.join(__dirname, "bahan-panjang");
const PER_BERKAS = 25;

// Feed yang TERBUKTI hidup dan membawa berita game/esports/teknologi.
// Yang sudah diuji mati tidak dimasukkan supaya tidak membuang waktu.
const FEED = [
    { nama: "Detik Inet", url: "https://inet.detik.com/rss", kategori: "Teknologi" },
    { nama: "Detik Sport", url: "https://sport.detik.com/rss", kategori: "Esports" },
    { nama: "CNN Indonesia", url: "https://www.cnnindonesia.com/teknologi/rss", kategori: "Teknologi" },
    { nama: "Revivaltv", url: "https://revivaltv.id/feed/", kategori: "Gaming" },
    { nama: "KINCIR", url: "https://kincir.com/rss", kategori: "Gaming" },
    { nama: "Uzone", url: "https://uzone.id/feed", kategori: "Teknologi" },
    { nama: "GenPI", url: "https://www.genpi.co/feed", kategori: "Gaming" },
    { nama: "JPNN", url: "https://www.jpnn.com/rss", kategori: "Teknologi" },
    { nama: "Hitekno", url: "https://www.hitekno.com/rss", kategori: "Teknologi" },
    { nama: "Mobitekno", url: "https://mobitekno.com/feed", kategori: "Teknologi" },
    { nama: "Jagat Review", url: "https://jagatreview.com/feed", kategori: "Teknologi" },
    { nama: "Droidlime", url: "https://droidlime.com/feed", kategori: "Teknologi" },
    { nama: "Sindonews Tekno", url: "https://tekno.sindonews.com/rss", kategori: "Teknologi" },
    { nama: "Republika", url: "https://www.republika.co.id/rss/teknologi", kategori: "Teknologi" },
    { nama: "ANTARA Tekno", url: "https://www.antaranews.com/rss/tekno.xml", kategori: "Teknologi" },
    { nama: "Katadata", url: "https://katadata.co.id/rss", kategori: "Teknologi" },
    { nama: "DailySocial", url: "https://dailysocial.id/feed", kategori: "Teknologi" },
    { nama: "Gizmologi", url: "https://gizmologi.id/feed", kategori: "Teknologi" },
    { nama: "Dexerto", url: "https://www.dexerto.com/feed/", kategori: "Gaming" },
    { nama: "Gamerant", url: "https://gamerant.com/feed/", kategori: "Gaming" },
    { nama: "The Esports Advocate", url: "https://theesportsadvocate.com/feed/", kategori: "Esports" },
    { nama: "Wired", url: "https://www.wired.com/feed/rss", kategori: "Teknologi" },
    { nama: "TechCrunch", url: "https://techcrunch.com/feed", kategori: "Teknologi" },
    { nama: "Ars Technica", url: "https://feeds.arstechnica.com/arstechnica/index", kategori: "Teknologi" },
    { nama: "Engadget", url: "https://www.engadget.com/rss.xml", kategori: "Teknologi" },
    { nama: "The Verge", url: "https://www.theverge.com/rss/index.xml", kategori: "Teknologi" },
    { nama: "Eurogamer", url: "https://www.eurogamer.net/feed", kategori: "Gaming" },
    { nama: "PC Gamer", url: "https://www.pcgamer.com/rss", kategori: "Gaming" },
    { nama: "GameSpot", url: "https://www.gamespot.com/feeds/game-news", kategori: "Gaming" },
    { nama: "IGN", url: "https://feeds.ign.com/ign/all", kategori: "Gaming" }
];

// Topik yang diminta pemilik toko: game, esports (MPL/ML), teknologi
const KATA_PENTING = [
    "mobile legends", "mpl", "mlbb", "moonton", "land of dawn", "bang bang",
    "evos", "onic", "rrq", "alter ego", "bigetron", "dewa united", "geek fam",
    "team liquid", "esports", "esport", "turnamen", "liga", "game", "gaming",
    "ai", "artificial intelligence", "kecerdasan artifisial", "startup",
    "apple", "google", "microsoft", "samsung", "iphone", "android", "chip",
    "robot", "data center", "internet", "keamanan siber", "cyber", "aplikasi",
    "teknologi", "digital", "ponsel", "laptop", "komputer", "gadget"
];

function ambil(url, timeoutMs = 16000, kedalaman = 0) {
    return new Promise((resolve) => {
        if (kedalaman > 4) return resolve({ status: 0, isi: "", error: "pengalihan berlebih" });
        const lib = url.startsWith("https") ? https : http;
        const req = lib.get(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
                "Accept": "application/rss+xml, application/xml, text/xml, */*",
                "Accept-Language": "id-ID,id;q=0.9,en;q=0.8"
            },
            timeout: timeoutMs
        }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                let tujuan;
                try { tujuan = new URL(res.headers.location, url).toString(); }
                catch (e) { return resolve({ status: 0, isi: "", error: "pengalihan rusak" }); }
                res.resume();
                return ambil(tujuan, timeoutMs, kedalaman + 1).then(resolve);
            }
            let d = "";
            res.on("data", (c) => { d += c; });
            res.on("end", () => resolve({ status: res.statusCode, isi: d, akhir: url }));
        });
        req.on("error", (e) => resolve({ status: 0, isi: "", error: e.message }));
        req.on("timeout", () => { req.destroy(); resolve({ status: 0, isi: "", error: "timeout" }); });
    });
}

function uraiFeed(xml) {
    const item = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
    return item.map((it) => {
        const j = it.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
        const l = it.match(/<link[^>]*href=["']([^"']+)["']/i) || it.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
        const t = it.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i);
        return {
            judul: j ? j[1].replace(/<[^>]+>/g, "").replace(/&[a-z]+;/gi, " ").replace(/\s+/g, " ").trim() : "",
            tautan: l ? l[1].trim() : "",
            tanggal: t ? t[1].trim() : ""
        };
    });
}

function judulLayak(judul) {
    const s = judul.toLowerCase();
    return KATA_PENTING.some((k) => s.includes(k));
}

(async () => {
    if (!fs.existsSync(KELUAR)) fs.mkdirSync(KELUAR, { recursive: true });

    console.log(`\n  ═══ KUMPULKAN BAHAN PANJANG ═══\n`);
    console.log(`  feed: ${FEED.length}\n`);

    // ── 1. Kumpulkan kandidat dari semua feed ──
    const kandidat = [];
    const judulTerpakai = new Set();

    for (const f of FEED) {
        const r = await ambil(f.url);
        if (r.status !== 200 || !r.isi) {
            console.log(`  ❌ ${f.nama.padEnd(22)} ${r.status || r.error}`);
            continue;
        }

        const item = uraiFeed(r.isi);
        let baru = 0;
        for (const it of item) {
            if (!it.judul || !it.tautan) continue;
            if (it.tautan.includes("news.google")) continue;
            if (!judulLayak(it.judul)) continue;

            const kunci = it.judul.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 55);
            if (judulTerpakai.has(kunci)) continue;
            judulTerpakai.add(kunci);

            kandidat.push({ ...it, media: f.nama, kategori: f.kategori });
            baru++;
        }
        console.log(`  ✅ ${f.nama.padEnd(22)} ${String(item.length).padStart(3)} item, ${baru} kandidat baru`);

        await new Promise((r) => setTimeout(r, 300));
    }

    console.log(`\n  total kandidat: ${kandidat.length}`);
    console.log(`  mengambil isi penuh... (ini butuh waktu)\n`);

    // ── 2. Ambil isi penuh, tulis bertahap ──
    const bahan = [];
    let no = 0, berhasil = 0, gagal = 0;
    let berkasKe = 0;

    const tulisBerkas = () => {
        if (bahan.length === 0) return;
        berkasKe++;
        const nama = `bahan-${String(berkasKe).padStart(2, "0")}.json`;
        fs.writeFileSync(path.join(KELUAR, nama), JSON.stringify(bahan, null, 2), "utf8");
        console.log(`     💾 ${nama}  (${bahan.length} berita)`);
        bahan.length = 0;
    };

    for (const k of kandidat) {
        no++;

        // Hentikan kalau sudah cukup banyak
        if (berhasil >= 600) break;

        try {
            const isi = await libIsi.ambilIsiPenuh(k.tautan);

            if (isi && isi.paragraf && isi.paragraf.length > 0) {
                const panjang = isi.paragraf.join(" ").length;

                // Hanya simpan yang benar-benar layak jadi berita
                if (panjang >= 700) {
                    bahan.push({
                        judul: k.judul,
                        kategori: k.kategori,
                        media: k.media,
                        tautan: k.tautan,
                        tanggal: k.tanggal,
                        panjang,
                        paragraf: isi.paragraf,
                        judulAsli: isi.judul || k.judul
                    });
                    berhasil++;

                    if (berhasil % 25 === 0) {
                        console.log(`     ${berhasil} berita terkumpul... (${no}/${kandidat.length} dicoba)`);
                    }
                    if (bahan.length >= PER_BERKAS) tulisBerkas();
                } else {
                    gagal++;
                }
            } else {
                gagal++;
            }
        } catch (e) {
            gagal++;
        }

        // Jeda supaya tidak dianggap menyerang server media
        await new Promise((r) => setTimeout(r, 900));

        // Lapor tiap 50 percobaan
        if (no % 50 === 0) {
            console.log(`     [${no}/${kandidat.length}] berhasil ${berhasil}, gagal ${gagal}`);
        }
    }

    tulisBerkas();

    // ── 3. Ringkasan ──
    const berkas = fs.readdirSync(KELUAR).filter((f) => f.startsWith("bahan-"));
    let total = 0;
    const perKategori = {};

    berkas.forEach((f) => {
        const d = JSON.parse(fs.readFileSync(path.join(KELUAR, f), "utf8"));
        total += d.length;
        d.forEach((b) => { perKategori[b.kategori] = (perKategori[b.kategori] || 0) + 1; });
    });

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     dicoba          : ${no}`);
    console.log(`     berhasil        : ${berhasil}`);
    console.log(`     gagal           : ${gagal}`);
    console.log(`     berkas          : ${berkas.length}`);
    console.log(`     total berita    : ${total}`);
    console.log(`\n     per kategori:`);
    Object.entries(perKategori).sort((a, b) => b[1] - a[1]).forEach(([c, n]) =>
        console.log(`       ${String(n).padStart(3)}  ${c}`));
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
