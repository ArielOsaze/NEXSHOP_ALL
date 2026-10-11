/*
  KUMPULKAN 100 BERITA MPL BARU (BAHAN MENTAH)
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "tambah 100 berita original tentang mpl khususnya match rrq onic dan
     match lainnya judul click bait"

  SUMBER (feed khusus tag MPL/MLBB, sudah diuji: 10/10 artikel MLBB):
    revivaltv.id/tag/mpl-id/feed/ + ?paged=2..5   -> ~42 artikel
    revivaltv.id/tag/mlbb/feed/   + ?paged=2..3   -> ~30 artikel
    esportsnesia.com/tag/mpl/feed/ + ?paged=2     -> ~16 artikel
    esportsnesia.com/tag/mobile-legends/feed/?paged=2..6 -> ~50 artikel

  Yang diambil HANYA yang belum ada di portal (judul sudah dinormalkan
  supaya kode HTML &#8211; tidak lagi dianggap judul berbeda).

  PEMAKAIAN
    node kumpulkan-100.js uji     # lihat 3 contoh
    node kumpulkan-100.js 100     # kumpulkan 100 berita -> JSON
*/

const fs = require("fs");
const path = require("path");
const L = require("./lib-berita.js");
const LIB_ISI = require("./lib-isi-artikel.js");

const MODE_UJI = process.argv[2] === "uji";
const JUMLAH = parseInt(process.argv[2], 10) || 100;
const BERKAS = path.resolve(__dirname, "bahan-100.json");

const FEED = [
    { nama: "Revival TV", url: "https://revivaltv.id/tag/mpl-id/feed/" },
    { nama: "Revival TV", url: "https://revivaltv.id/tag/mpl-id/feed/?paged=2" },
    { nama: "Revival TV", url: "https://revivaltv.id/tag/mpl-id/feed/?paged=3" },
    { nama: "Revival TV", url: "https://revivaltv.id/tag/mpl-id/feed/?paged=4" },
    { nama: "Revival TV", url: "https://revivaltv.id/tag/mpl-id/feed/?paged=5" },
    { nama: "Revival TV", url: "https://revivaltv.id/tag/mlbb/feed/" },
    { nama: "Revival TV", url: "https://revivaltv.id/tag/mlbb/feed/?paged=2" },
    { nama: "Revival TV", url: "https://revivaltv.id/tag/mlbb/feed/?paged=3" },
    // Tag tim -- khusus match RRQ / ONIC / EVOS (permintaan pemilik toko)
    { nama: "Revival TV", url: "https://revivaltv.id/tag/onic/feed/" },
    { nama: "Revival TV", url: "https://revivaltv.id/tag/evos/feed/" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mpl/feed/" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mpl/feed/?paged=2" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/rrq/feed/" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/onic/feed/" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/evos/feed/" },
    // Arsip panjang Mobile Legends (masih 10/10 MLBB sampai halaman 12)
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mobile-legends/feed/?paged=2" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mobile-legends/feed/?paged=3" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mobile-legends/feed/?paged=4" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mobile-legends/feed/?paged=5" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mobile-legends/feed/?paged=6" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mobile-legends/feed/?paged=7" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mobile-legends/feed/?paged=8" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mobile-legends/feed/?paged=9" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mobile-legends/feed/?paged=10" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mobile-legends/feed/?paged=11" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mobile-legends/feed/?paged=12" }
];

// Judul WAJIB memuat penanda MPL/MLBB
const KUAT = /mobile legends|mlbb|mpl id|mpl indonesia|mpl s\d|moonton|onic|evos|rrq|alter ego|bigetron|geek fam|dewa united|navi|team liquid|tlid|rebirth|fnatic|kairi|sanz|ferxiic|alberttt|faviannn|hazle|kiboy|cw |skylar|baloyskie|aran|drichel/i;

const ICON = /[\u2190-\u21FF\u2300-\u27BF\u2B00-\u2BFF\uFE0F\u20E3]|[\uD83C-\uD83E][\uDC00-\uDFFF]|[\uD83D][\uDC00-\uDFFF]|[\u2122\u00AE\u00A9]/gu;

function bersihTeks(teks) {
    return String(teks || "")
        .replace(ICON, " ")
        .replace(/&#8211;|&#8212;|&ndash;|&mdash;/g, "\u2013")
        .replace(/&#8216;|&#8217;|&lsquo;|&rsquo;/g, "\u2019")
        .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
        .replace(/&#8230;|&hellip;/g, "...")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#0?39;|&apos;/g, "'")
        .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(parseInt(n, 10)))
        .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16)))
        .replace(/\s{2,}/g, " ")
        .trim();
}

// Kunci judul untuk mendeteksi duplikat (tanda baca diseragamkan)
function kunciJudul(judul) {
    return String(judul || "")
        .toLowerCase()
        .replace(/[\u2010-\u2015\u2212]/g, "-")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}

const SAMPAH = [
    /^(baca juga|lihat juga|simak juga|related|berita terkait|artikel terkait)/i,
    /^(share|bagikan|tweet|whatsapp|facebook|twitter|copy link|salin)/i,
    /(klik di sini|kunjungi|subscribe|follow us|ikuti kami|donasi)/i,
    /^(tag|kategori|label|penulis|author)\s*:/i,
    /(reading time|menit baca|\d+ menit lalu)/i,
    /^(sumber|source|foto|photo|image|credit|editor)\s*:/i,
    /^[\s|›>•\-–—]+$/,
    /^(\d+\s*(jam|menit|hari|detik))\s*(lalu|yang lalu|ago)?$/i,
    /(copyright|hak cipta|all rights reserved)/i,
    /^(home|beranda|news|berita|gaming|esports|teknologi|sport)\s*[|›>]/i,
    /^(ikuti|dapatkan|update)\s+(berita|info)/i,
    /(iklan|advertisement|sponsored)/i
];

function bukanIsi(p) {
    const t = String(p || "").trim();
    if (t.length < 45) return true;
    return SAMPAH.some((pola) => pola.test(t));
}

(async () => {
    console.log(`\n  ═══ KUMPULKAN 100 BERITA MPL ═══\n`);

    const sb = L.db();
    const { data: ada } = await sb.from("news_articles").select("title");
    const adaSet = new Set((ada || []).map((x) => kunciJudul(x.title)));
    console.log(`  berita yang sudah ada: ${(ada || []).length}\n`);

    // ── Kumpulkan judul baru ───────────────────────────────────────────
    const kandidat = [];
    const sudah = new Set();

    for (const f of FEED) {
        try {
            const item = await L.ambilDariRss({ nama: f.nama, url: f.url, kategori: "Esports" });
            let masuk = 0;
            for (const it of item) {
                const judul = bersihTeks(it.judul || "");
                if (!judul || judul.length < 20) continue;
                if (!KUAT.test(judul)) continue;

                const kunci = kunciJudul(judul);
                if (adaSet.has(kunci) || sudah.has(kunci)) continue;
                sudah.add(kunci);

                kandidat.push({
                    judul, sumber: f.nama, url: it.link || it.url,
                    kategori: "Esports", ringkas: it.isi
                });
                masuk++;
            }
            const jalur = String(f.url).replace(/^https?:\/\/[^/]+/, "");
            console.log(`  ${f.nama.padEnd(13)} ${jalur.padEnd(46)} +${masuk}`);
        } catch (e) {
            console.log(`  ${f.nama.padEnd(13)} ❌ ${e.message.slice(0, 40)}`);
        }
    }

    console.log(`\n  kandidat BARU: ${kandidat.length}\n`);

    // ── Ambil isi panjang ──────────────────────────────────────────────
    const batas = MODE_UJI ? 3 : JUMLAH;
    const siap = [];

    for (const k of kandidat) {
        if (siap.length >= batas) break;

        let paragraf = [];
        try {
            const h = await LIB_ISI.ambilIsiPenuh(k.url);
            if (h && Array.isArray(h.paragraf) && h.paragraf.length >= 3) paragraf = h.paragraf;
            else if (h && h.teks) paragraf = String(h.teks).split(/\n{2,}/);
        } catch (e) { /* pakai ringkasan */ }

        paragraf = paragraf.map(bersihTeks).filter((p) => p && !bukanIsi(p));

        let panjang = paragraf.join(" ").length;

        if (panjang < 1200) {
            const cadangan = String(k.ringkas || "").split(/\n{2,}/).map(bersihTeks).filter((p) => p && !bukanIsi(p));
            if (cadangan.join(" ").length > panjang) {
                paragraf = cadangan;
                panjang = paragraf.join(" ").length;
            }
        }

        if (panjang < 1200) {
            console.log(`  ⚠  pendek (${panjang}): ${k.judul.slice(0, 46)}`);
            continue;
        }

        siap.push({
            judul: k.judul, paragraf, panjang,
            sumber: k.sumber, url: k.url, kategori: k.kategori
        });

        if (siap.length % 10 === 0) console.log(`  ... ${siap.length} terkumpul`);
    }

    console.log(`\n  ── SIAP: ${siap.length} berita ──\n`);
    siap.slice(0, 12).forEach((s, i) => {
        console.log(`  ${String(i + 1).padStart(3)}. ${s.judul.slice(0, 70)}`);
        console.log(`       ${s.panjang} karakter | ${s.paragraf.length} paragraf | ${s.sumber}`);
    });
    if (siap.length > 12) console.log(`  ... dan ${siap.length - 12} lagi`);

    if (MODE_UJI) {
        console.log(`\n  (mode uji -- tidak disimpan)\n`);
        return;
    }

    fs.writeFileSync(BERKAS, JSON.stringify(siap, null, 2), "utf8");
    console.log(`\n  💾 ${BERKAS}  (${siap.length} berita)\n`);
})().catch((e) => console.log("  ❌ " + e.message));
