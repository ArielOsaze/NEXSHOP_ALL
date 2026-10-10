/*
  CARI BAHAN BERITA MPL ID / MOBILE LEGENDS
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "banyttakin mpl id"

  KEADAAN SEKARANG:
    Hanya 12 berita yang judulnya soal ML/MPL (2 di antaranya positif palsu).
    Dari 307 berita: 212 Teknologi, 70 Esports, 25 Gaming.

  CARA MENCARI BAHAN:
    Memakai RSS LANGSUNG dari media (bukan Google News -- sudah terbukti
    kode tautannya tidak menyimpan URL).

    Sumber yang dicoba:
      1. RSS yang sudah ada di lib-berita.js
      2. RSS khusus esports/gaming Indonesia
      3. Pencarian langsung di situs berita gaming

  Penyaring: judul/isi harus BENAR-BENAR menyebut ML/MPL/MLBB/Moonton
  atau tim MPL ID (Evos, Onic, RRQ, Bigetron, Alter Ego, Geek Fam,
  Dewa United, Team Liquid ID, Rebellion, Aura, Fnatic ONIC).

  Hasil disimpan ke berkas JSON supaya bisa diperiksa dulu sebelum ditulis.
*/

const fs = require("fs");
const path = require("path");

/** RSS tambahan yang khusus esports/gaming. */
const SUMBER = [
    { nama: "Kincir", url: "https://kincir.com/rss", kategori: "Gaming" },
    { nama: "Kincir Esports", url: "https://kincir.com/esports/rss", kategori: "Gaming" },
    { nama: "Duniaku", url: "https://duniaku.idntimes.com/rss", kategori: "Gaming" },
    { nama: "GGWP IDN", url: "https://ggwp.id/rss", kategori: "Gaming" },
    { nama: "Esports.id", url: "https://esports.id/rss", kategori: "Esports" },
    { nama: "One Esports", url: "https://www.oneesports.id/feed", kategori: "Esports" },
    { nama: "Ligagame", url: "https://ligagame.com/feed", kategori: "Esports" },
    { nama: "Sportstars", url: "https://www.sportstars.id/feed", kategori: "Esports" },
    { nama: "Detik Inet", url: "https://inet.detik.com/rss", kategori: "Teknologi" },
    { nama: "Detik Sport", url: "https://sport.detik.com/rss", kategori: "Esports" },
    { nama: "CNN Olahraga", url: "https://www.cnnindonesia.com/olahraga/rss", kategori: "Esports" },
    { nama: "ANTARA Olahraga", url: "https://www.antaranews.com/rss/olahraga.xml", kategori: "Esports" },
    { nama: "ANTARA Terkini", url: "https://www.antaranews.com/rss/terkini.xml", kategori: "Teknologi" },
    { nama: "Tribun Gaming", url: "https://www.tribunnews.com/rss", kategori: "Gaming" },
    { nama: "Suara Gaming", url: "https://www.suara.com/rss/game", kategori: "Gaming" },
    { nama: "Kompas Tekno", url: "https://tekno.kompas.com/rss", kategori: "Teknologi" },
    { nama: "Liputan6 Tekno", url: "https://www.liputan6.com/rss/tekno", kategori: "Teknologi" },
    { nama: "Okezone Techno", url: "https://techno.okezone.com/rss", kategori: "Teknologi" },
    { nama: "Medcom Tekno", url: "https://www.medcom.id/rss/teknologi", kategori: "Teknologi" },
    { nama: "JPNN Teknologi", url: "https://www.jpnn.com/rss/teknologi", kategori: "Teknologi" }
];

/** Kata kunci MPL ID / Mobile Legends. */
const KUNCI_ML = /\bMPL\b|\bMLBB\b|Mobile Legends|Moonton|Evos|ONIC|RRQ|Bigetron|Alter Ego|Geek Fam|Dewa United|Team Liquid|TLID|Rebellion|Aura Esports|Fnatic|M6|M7|M-Series|Turbo|MPL ID|Liga Mobile Legends/i;

/** Ambil RSS dan uraikan jadi daftar berita. */
async function ambilRss(nama, url) {
    const kendali = new AbortController();
    const waktu = setTimeout(() => kendali.abort(), 20000);
    try {
        const r = await fetch(url, {
            signal: kendali.signal,
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
                "Accept": "application/rss+xml, application/xml, text/xml, */*"
            }
        });
        clearTimeout(waktu);
        if (!r.ok) return [];

        const xml = await r.text();
        const item = [];

        for (const m of xml.matchAll(/<item[\s\S]*?<\/item>/gi)) {
            const blok = m[0];
            const ambil = (tag) => {
                const x = blok.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
                if (!x) return "";
                return x[1]
                    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
                    .replace(/<[^>]+>/g, " ")
                    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
                    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
                    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
                    .replace(/&#8211;/g, "–").replace(/&#8217;/g, "'")
                    .replace(/\s+/g, " ").trim();
            };

            const judul = ambil("title");
            const tautan = ambil("link");
            const isi = ambil("description") || ambil("content:encoded");
            const tanggal = ambil("pubDate");

            if (!judul || !tautan) continue;

            item.push({ sumber: nama, judul, tautan, isi, tanggal });
        }

        return item;
    } catch (e) {
        clearTimeout(waktu);
        return [];
    }
}

(async () => {
    console.log(`\n  ═══ CARI BAHAN MPL ID / MOBILE LEGENDS ═══\n`);

    const semua = [];
    let berhasil = 0;

    for (const s of SUMBER) {
        const item = await ambilRss(s.nama, s.url);
        if (item.length) berhasil++;
        console.log(`  ${item.length ? "✅" : "○ "} ${s.nama.padEnd(18)} ${item.length} item`);
        semua.push(...item);
        await new Promise((r) => setTimeout(r, 400));
    }

    console.log(`\n  RSS berhasil: ${berhasil}/${SUMBER.length}`);
    console.log(`  total item  : ${semua.length}`);

    // ── Saring yang benar-benar soal ML/MPL ──
    const ml = semua.filter((x) => KUNCI_ML.test(x.judul + " " + x.isi.slice(0, 400)));

    // Buang duplikat
    const unik = new Map();
    for (const x of ml) {
        const kunci = x.judul.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 60);
        if (!unik.has(kunci)) unik.set(kunci, x);
    }

    const hasil = [...unik.values()];

    console.log(`  soal ML/MPL : ${hasil.length}\n`);

    hasil.slice(0, 30).forEach((x, i) => {
        console.log(`  ${String(i + 1).padStart(2)}. [${x.sumber}] ${x.judul.slice(0, 68)}`);
    });

    // Simpan
    const keluar = path.join(__dirname, "bahan-mpl.json");
    fs.writeFileSync(keluar, JSON.stringify(hasil, null, 2), "utf8");
    console.log(`\n  ✅ disimpan: editorial/bahan-mpl.json (${hasil.length} berita)\n`);
})().catch((e) => console.log("  ❌ " + e.message));
