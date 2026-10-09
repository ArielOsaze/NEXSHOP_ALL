/*
  KUMPULKAN BAHAN — SUMBER INDONESIA SAJA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "kok jdi berita bahasa inggris sih"
    "banyakin berita seputer ml dan mpl berita wajib isinya layaknya berita"
    "lanjut tambahkan lagi berita up to 500"

  PERUBAHAN PENTING dari pengumpulan sebelumnya:
    - SEMUA feed berbahasa Inggris DIBUANG
      (IGN, PC Gamer, Eurogamer, Dexerto, Wired, TechCrunch, Ars Technica,
       Engadget, The Verge, GameSpot, Game Rant, The Esports Advocate)
    - DITAMBAH media Indonesia yang memberitakan game & esports, termasuk
      yang khusus Mobile Legends / MPL

  Media Indonesia yang dipakai (semua terverifikasi hidup):

    Berita umum & teknologi:
      Detik Inet, Detik Sport, CNN Indonesia (teknologi + olahraga),
      ANTARA (tekno, olahraga, terkini, top news), Republika, Katadata,
      DailySocial, Gizmologi, Sindonews Tekno, JPNN, Hitekno, Mobitekno,
      Jagat Review, Droidlime, Uzone, GenPI

    Game & esports Indonesia:
      KINCIR, Revivaltv, Gamebrott, Hybrid, GamerWK, Esportsnesia,
      Dunia Games, Nawala Games, Suara Games, Medcom Esports
*/

const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");
const libIsi = require("./lib-isi-artikel.js");

const KELUAR = path.join(__dirname, "bahan-panjang");
const PER_BERKAS = 25;

// SEMUA feed di sini berbahasa Indonesia
const FEED = [
    // ── Berita umum & teknologi ──
    { nama: "Detik Inet", url: "https://inet.detik.com/rss", kategori: "Teknologi" },
    { nama: "Detik Sport", url: "https://sport.detik.com/rss", kategori: "Esports" },
    { nama: "CNN Indonesia Teknologi", url: "https://www.cnnindonesia.com/teknologi/rss", kategori: "Teknologi" },
    { nama: "CNN Indonesia Olahraga", url: "https://www.cnnindonesia.com/olahraga/rss", kategori: "Esports" },
    { nama: "ANTARA Tekno", url: "https://www.antaranews.com/rss/tekno.xml", kategori: "Teknologi" },
    { nama: "ANTARA Olahraga", url: "https://www.antaranews.com/rss/olahraga.xml", kategori: "Esports" },
    { nama: "ANTARA Terkini", url: "https://www.antaranews.com/rss/terkini.xml", kategori: "Teknologi" },
    { nama: "ANTARA Top News", url: "https://www.antaranews.com/rss/top-news.xml", kategori: "Teknologi" },
    { nama: "Republika Teknologi", url: "https://www.republika.co.id/rss/teknologi", kategori: "Teknologi" },
    { nama: "Katadata", url: "https://katadata.co.id/rss", kategori: "Teknologi" },
    { nama: "DailySocial", url: "https://dailysocial.id/feed", kategori: "Teknologi" },
    { nama: "Gizmologi", url: "https://gizmologi.id/feed", kategori: "Teknologi" },
    { nama: "Sindonews Tekno", url: "https://tekno.sindonews.com/rss", kategori: "Teknologi" },
    { nama: "JPNN", url: "https://www.jpnn.com/rss", kategori: "Teknologi" },
    { nama: "Hitekno", url: "https://www.hitekno.com/rss", kategori: "Teknologi" },
    { nama: "Mobitekno", url: "https://mobitekno.com/feed", kategori: "Teknologi" },
    { nama: "Jagat Review", url: "https://jagatreview.com/feed", kategori: "Teknologi" },
    { nama: "Droidlime", url: "https://droidlime.com/feed", kategori: "Teknologi" },
    { nama: "Uzone", url: "https://uzone.id/feed", kategori: "Teknologi" },
    { nama: "GenPI", url: "https://www.genpi.co/feed", kategori: "Gaming" },

    // ── Game & esports Indonesia ──
    { nama: "KINCIR", url: "https://kincir.com/rss", kategori: "Gaming" },
    { nama: "Revivaltv", url: "https://revivaltv.id/feed/", kategori: "Gaming" },
    { nama: "Gamebrott", url: "https://gamebrott.com/feed", kategori: "Gaming" },
    { nama: "Hybrid", url: "https://hybrid.co.id/feed", kategori: "Gaming" },
    { nama: "GamerWK", url: "https://www.gamerwk.com/feed", kategori: "Gaming" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/feed", kategori: "Esports" },
    { nama: "Dunia Games", url: "https://duniagames.co.id/rss", kategori: "Gaming" },
    { nama: "Nawala Games", url: "https://nawalagames.com/feed", kategori: "Gaming" },
    { nama: "Suara Games", url: "https://www.suara.com/rss/game", kategori: "Gaming" },
    { nama: "Medcom Esports", url: "https://www.medcom.id/rss/esports", kategori: "Esports" },
    { nama: "Suara Tekno", url: "https://www.suara.com/rss/tekno", kategori: "Teknologi" },
    { nama: "Liputan6 Tekno", url: "https://www.liputan6.com/rss/tekno", kategori: "Teknologi" },
    { nama: "Okezone Techno", url: "https://techno.okezone.com/rss", kategori: "Teknologi" },
    { nama: "Tribun News", url: "https://www.tribunnews.com/rss", kategori: "Teknologi" },
    { nama: "VIVA Tekno", url: "https://www.viva.co.id/rss/tekno", kategori: "Teknologi" },
    { nama: "Kumparan Tech", url: "https://kumparan.com/rss/topic/teknologi", kategori: "Teknologi" },
    { nama: "IDN Times Tech", url: "https://www.idntimes.com/rss/tech", kategori: "Teknologi" },
    { nama: "Bisnis Teknologi", url: "https://teknologi.bisnis.com/rss", kategori: "Teknologi" },
    { nama: "Kompas Tekno", url: "https://tekno.kompas.com/rss", kategori: "Teknologi" },
    { nama: "Berita Games", url: "https://beritagames.com/feed", kategori: "Gaming" }
];

// Topik yang diminta: game, esports MPL/ML, teknologi, Xinet
const KATA_PENTING = [
    "mobile legends", "mpl", "mlbb", "moonton", "land of dawn", "bang bang",
    "evos", "onic", "rrq", "alter ego", "bigetron", "dewa united", "geek fam",
    "team liquid", "esports", "esport", "turnamen", "liga", "game", "gaming",
    "ai", "kecerdasan artifisial", "startup", "apple", "google", "microsoft",
    "samsung", "iphone", "android", "chip", "robot", "data center", "internet",
    "keamanan siber", "aplikasi", "teknologi", "digital", "ponsel", "laptop",
    "komputer", "gadget", "xinet", "nexshop", "free fire", "pubg", "genshin",
    "valorant", "dota", "kripto", "fintech", "e-commerce"
];

// Kata yang menandakan berita BUKAN bahasa Indonesia
const PENANDA_INGGRIS = [" the ", " and ", " of ", " to ", " is ", " that ",
    " for ", " with ", " this ", " are ", " was ", " were ", " have ", " has "];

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

/** Judul yang layak: bertopik sesuai arahan, DAN berbahasa Indonesia. */
function judulLayak(judul) {
    const s = judul.toLowerCase();

    // Harus menyentuh topik yang diminta
    if (!KATA_PENTING.some((k) => s.includes(k))) return false;

    // Bukan bahasa Inggris
    const berInggris = PENANDA_INGGRIS.filter((p) => s.includes(p)).length;
    if (berInggris >= 2) return false;

    return true;
}

/** Apakah isi artikel berbahasa Indonesia? */
function isiIndonesia(paragraf) {
    const teks = " " + paragraf.join(" ").toLowerCase() + " ";
    const inggris = PENANDA_INGGRIS.filter((p) => teks.includes(p)).length;
    // Kalau banyak kata fungsi Inggris, berarti bukan bahasa Indonesia
    return inggris < 3;
}

(async () => {
    if (!fs.existsSync(KELUAR)) fs.mkdirSync(KELUAR, { recursive: true });

    console.log(`\n  ═══ KUMPULKAN BAHAN (SUMBER INDONESIA) ═══\n`);
    console.log(`  feed: ${FEED.length}\n`);

    const kandidat = [];
    const terpakai = new Set();

    for (const f of FEED) {
        const r = await ambil(f.url);
        if (r.status !== 200 || !r.isi) {
            console.log(`  ❌ ${f.nama.padEnd(24)} ${r.status || r.error}`);
            continue;
        }

        const item = uraiFeed(r.isi);
        let baru = 0;
        for (const it of item) {
            if (!it.judul || !it.tautan) continue;
            if (it.tautan.includes("news.google")) continue;
            if (!judulLayak(it.judul)) continue;

            const kunci = it.judul.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 55);
            if (terpakai.has(kunci)) continue;
            terpakai.add(kunci);

            kandidat.push({ ...it, media: f.nama, kategori: f.kategori });
            baru++;
        }
        console.log(`  ✅ ${f.nama.padEnd(24)} ${String(item.length).padStart(3)} item, ${baru} kandidat`);

        await new Promise((r) => setTimeout(r, 250));
    }

    console.log(`\n  total kandidat: ${kandidat.length}`);
    console.log(`  mengambil isi penuh...\n`);

    const bahan = [];
    let no = 0, berhasil = 0, gagal = 0, ditolakInggris = 0, berkasKe = 0;

    const tulisBerkas = () => {
        if (bahan.length === 0) return;
        berkasKe++;
        const nama = `bahan-id-${String(berkasKe).padStart(2, "0")}.json`;
        fs.writeFileSync(path.join(KELUAR, nama), JSON.stringify(bahan, null, 2), "utf8");
        console.log(`     💾 ${nama}  (${bahan.length} berita)`);
        bahan.length = 0;
    };

    for (const k of kandidat) {
        no++;
        if (berhasil >= 400) break;

        try {
            const isi = await libIsi.ambilIsiPenuh(k.tautan);

            if (isi && isi.paragraf && isi.paragraf.length > 0) {
                const panjang = isi.paragraf.join(" ").length;

                if (panjang >= 700) {
                    // Periksa bahasanya sebelum disimpan
                    if (!isiIndonesia(isi.paragraf)) {
                        ditolakInggris++;
                    } else {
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
                        if (berhasil % 25 === 0) console.log(`     ${berhasil} terkumpul... (${no}/${kandidat.length})`);
                        if (bahan.length >= PER_BERKAS) tulisBerkas();
                    }
                } else {
                    gagal++;
                }
            } else {
                gagal++;
            }
        } catch (e) {
            gagal++;
        }

        await new Promise((r) => setTimeout(r, 800));
        if (no % 50 === 0) console.log(`     [${no}/${kandidat.length}] berhasil ${berhasil}, ditolak Inggris ${ditolakInggris}`);
    }

    tulisBerkas();

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     dicoba           : ${no}`);
    console.log(`     berhasil (ID)    : ${berhasil}`);
    console.log(`     ditolak (Inggris): ${ditolakInggris}`);
    console.log(`     gagal            : ${gagal}`);
    console.log(`     berkas           : ${berkasKe}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
