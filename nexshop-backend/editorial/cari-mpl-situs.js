/*
  CARI BERITA MPL ID DARI SITUS MEDIA ESPORTS LANGSUNG
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "banyttakin mpl id"

  KENAPA RSS TIDAK CUKUP:
    Dari 20 RSS yang dicoba, hanya 7 berhasil dan hanya memberi 2 berita
    MPL ID BARU (sisanya sudah ada atau positif palsu -- "Dewa United"
    itu nama klub sepak bola, bukan tim MPL).

    Media esports Indonesia kebanyakan tidak menyediakan RSS.

  CARA SEKARANG:
    Buka LANGSUNG halaman kategori/section esports dari situs media,
    lalu ambil daftar judul + tautannya dari HTML.

  Situs yang dicoba:
    - kincir.com (esports & gaming)
    - esports.id
    - oneesports.id
    - duniaku.idntimes.com
    - ggwp.id
    - ligagame.com
    - sportstars.id
    - detik.com (tag MPL)
    - tribunnews (tag MPL)

  Penyaring: judul harus menyebut ML/MPL/MLBB/Moonton atau tim MPL ID.
*/

const fs = require("fs");
const path = require("path");

const HALAMAN = [
    { nama: "Kincir Esports", url: "https://kincir.com/esports/", kategori: "Esports" },
    { nama: "Kincir Games", url: "https://kincir.com/games/", kategori: "Gaming" },
    { nama: "Esports.id", url: "https://esports.id/", kategori: "Esports" },
    { nama: "One Esports ID", url: "https://www.oneesports.id/", kategori: "Esports" },
    { nama: "Duniaku", url: "https://duniaku.idntimes.com/", kategori: "Gaming" },
    { nama: "GGWP", url: "https://ggwp.id/", kategori: "Gaming" },
    { nama: "Ligagame", url: "https://ligagame.com/", kategori: "Esports" },
    { nama: "Sportstars", url: "https://www.sportstars.id/", kategori: "Esports" },
    { nama: "Detik Tag MPL", url: "https://www.detik.com/tag/mpl-id", kategori: "Esports" },
    { nama: "Detik Tag Mobile Legends", url: "https://www.detik.com/tag/mobile-legends", kategori: "Esports" },
    { nama: "Tribun Tag MPL", url: "https://www.tribunnews.com/tag/mpl", kategori: "Esports" },
    { nama: "Liputan6 Tag Esports", url: "https://www.liputan6.com/tag/esports", kategori: "Esports" },
    { nama: "ANTARA Tag Esports", url: "https://www.antaranews.com/tag/esports", kategori: "Esports" },
    { nama: "Kompas Tag Esports", url: "https://www.kompas.com/tag/esports", kategori: "Esports" }
];

const KUNCI_ML = /\bMPL\b|\bMLBB\b|Mobile Legends|Moonton|Evos|ONIC|RRQ|Bigetron|Alter Ego|Geek Fam|Team Liquid ID|TLID|Rebellion|Aura Esports|Fnatic|M6|M7|M-Series/i;

/** Kunci yang menandakan berita SEPAK BOLA (positif palsu "Dewa United"). */
const BUKAN_ML = /Persib|Persija|Arema|Bhayangkara|Super League|Liga 1|Liga 2|sepak bola|football|soccer|FIFA|Timnas|BRI Liga/i;

/** Ambil halaman HTML dan cari judul + tautan. */
async function ambilJudul(nama, url) {
    const kendali = new AbortController();
    const waktu = setTimeout(() => kendali.abort(), 22000);
    try {
        const r = await fetch(url, {
            signal: kendali.signal,
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
                "Accept": "text/html,application/xhtml+xml",
                "Accept-Language": "id-ID,id;q=0.9"
            }
        });
        clearTimeout(waktu);
        if (!r.ok) return { status: r.status, item: [] };

        const html = await r.text();
        const item = [];
        const dilihat = new Set();

        // Cari tautan + teks judul
        for (const m of html.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]{5,200}?)<\/a>/gi)) {
            const tautan = m[1];
            const teks = m[2]
                .replace(/<[^>]+>/g, " ")
                .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
                .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
                .replace(/&#8211;/g, "–").replace(/&#8217;/g, "'")
                .replace(/\s+/g, " ").trim();

            if (teks.length < 25 || teks.length > 180) continue;
            if (!KUNCI_ML.test(teks)) continue;
            if (BUKAN_ML.test(teks)) continue;
            if (dilihat.has(teks)) continue;
            dilihat.add(teks);

            // Tautan harus absolut atau bisa dijadikan absolut
            let abs = tautan;
            if (tautan.startsWith("/")) {
                try { abs = new URL(tautan, url).href; } catch (e) { continue; }
            }
            if (!/^https?:/.test(abs)) continue;

            item.push({ sumber: nama, judul: teks, tautan: abs });
        }

        return { status: r.status, item };
    } catch (e) {
        clearTimeout(waktu);
        return { status: 0, item: [], galat: e.message.slice(0, 40) };
    }
}

(async () => {
    console.log(`\n  ═══ CARI MPL ID DARI SITUS MEDIA ═══\n`);

    const semua = [];

    for (const h of HALAMAN) {
        const { status, item, galat } = await ambilJudul(h.nama, h.url);
        const tanda = item.length ? "✅" : (status === 200 ? "○ " : "❌");
        console.log(`  ${tanda} ${h.nama.padEnd(24)} ${status || galat || ""}  ${item.length} judul MPL`);
        semua.push(...item);
        await new Promise((r) => setTimeout(r, 500));
    }

    // Buang duplikat judul
    const unik = new Map();
    for (const x of semua) {
        const kunci = x.judul.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 55);
        if (!unik.has(kunci)) unik.set(kunci, x);
    }

    const hasil = [...unik.values()];

    console.log(`\n  total judul MPL: ${hasil.length}\n`);
    hasil.slice(0, 40).forEach((x, i) => console.log(`  ${String(i + 1).padStart(2)}. [${x.sumber}] ${x.judul.slice(0, 70)}`));

    const keluar = path.join(__dirname, "bahan-mpl.json");

    // Gabungkan dengan hasil pencarian sebelumnya kalau ada
    let lama = [];
    try { lama = JSON.parse(fs.readFileSync(keluar, "utf8")); } catch (e) {}

    const gabung = new Map();
    for (const x of [...lama, ...hasil]) {
        const kunci = x.judul.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 55);
        if (!gabung.has(kunci)) gabung.set(kunci, x);
    }

    fs.writeFileSync(keluar, JSON.stringify([...gabung.values()], null, 2), "utf8");
    console.log(`\n  ✅ disimpan: editorial/bahan-mpl.json (${gabung.size} judul)\n`);
})().catch((e) => console.log("  ❌ " + e.message));
