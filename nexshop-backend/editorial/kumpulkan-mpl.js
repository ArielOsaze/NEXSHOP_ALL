/*
  LANGKAH 1: KUMPULKAN BAHAN BERITA MPL ID (tanpa foto dulu)
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "banyttakin mpl id"

  Kenapa tanpa foto dulu: foto MLBB TIDAK ADA di Wikimedia Commons (sudah
  diuji berkali-kali, hasilnya selalu null atau foto melenceng seperti
  bendera polisi / stasiun kereta / botol soda). Satu-satunya foto yang
  BENAR-BENAR berkaitan adalah TANGKAPAN HALAMAN SITUS ESPORTS, dan itu
  harus diambil dari Chrome lokal (server tidak punya Chrome).

  Jadi alurnya 3 langkah:
    LANGKAH 1 (di sini, di server) : kumpulkan judul + isi panjang -> JSON
    LANGKAH 2 (di lokal)           : tangkap halaman esports -> .webp
    LANGKAH 3 (di server)          : pasang foto + simpan ke portal

  ATURAN YANG DIPATUHI:
    - Penulis "NexShop Editorial"
    - Isi panjang (min 1200 karakter), bukan ringkasan
    - Judul & isi tanpa icon/emoji
    - Kode HTML (&#8211;) diubah jadi karakter biasa
    - Foto tidak kembar (1 foto = 1 berita)
    - Tidak ada "Translate"

  PEMAKAIAN
    node kumpulkan-mpl.js uji       # lihat 3 contoh, tidak disimpan
    node kumpulkan-mpl.js 30        # kumpulkan 30 berita -> JSON
*/

const fs = require("fs");
const path = require("path");
const L = require("./lib-berita.js");
const LIB_ISI = require("./lib-isi-artikel.js");

const MODE_UJI = process.argv[2] === "uji";
const JUMLAH = parseInt(process.argv[2], 10) || 25;
const BERKAS = path.resolve(__dirname, "bahan-mpl.json");

// ── Feed khusus tag MPL/MLBB (sudah diuji: 10/10 artikel MLBB) ─────────
const SUMBER = [
    { nama: "Revival TV", url: "https://revivaltv.id/tag/mpl-id/feed/", kategori: "Esports" },
    { nama: "Revival TV", url: "https://revivaltv.id/tag/mpl-id/feed/?paged=2", kategori: "Esports" },
    { nama: "Revival TV", url: "https://revivaltv.id/tag/mpl-id/feed/?paged=3", kategori: "Esports" },
    { nama: "Revival TV", url: "https://revivaltv.id/tag/mlbb/feed/", kategori: "Esports" },
    { nama: "Revival TV", url: "https://revivaltv.id/tag/mlbb/feed/?paged=2", kategori: "Esports" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mpl/feed/", kategori: "Esports" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mpl/feed/?paged=2", kategori: "Esports" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mobile-legends/feed/", kategori: "Esports" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mobile-legends/feed/?paged=2", kategori: "Esports" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mobile-legends/feed/?paged=3", kategori: "Esports" }
];

// ── Judul WAJIB memuat kata MPL/MLBB (penanda paling kuat) ─────────────
const KUAT = /mobile legends|mlbb|mpl id|mpl indonesia|mpl s\d|moonton|onic|evos|rrq|alter ego|bigetron|geek fam|dewa united|navi|team liquid|rebirth|faviannn|kairi|sanz|ferxiic|alberttt|mpl/i;

// ── Icon yang dilarang ────────────────────────────────────────────────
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

// ── Paragraf yang BUKAN isi berita ────────────────────────────────────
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
    console.log(`\n  ═══ LANGKAH 1: KUMPULKAN BAHAN BERITA MPL ID ═══\n`);

    const sb = L.db();
    const { data: ada } = await sb.from("news_articles").select("title");
    const adaSet = new Set((ada || []).map((x) => String(x.title || "").toLowerCase().replace(/\W+/g, " ").trim()));
    console.log(`  berita yang sudah ada: ${(ada || []).length}\n`);

    // ── Kumpulkan judul ────────────────────────────────────────────────
    const kandidat = [];
    const sudah = new Set();

    for (const s of SUMBER) {
        try {
            const item = await L.ambilDariRss(s);
            let masuk = 0;
            for (const it of item) {
                const judul = bersihTeks(it.judul || "");
                if (!judul || judul.length < 20) continue;
                if (!KUAT.test(judul)) continue;

                const kunci = judul.toLowerCase().replace(/\W+/g, " ").trim();
                if (adaSet.has(kunci) || sudah.has(kunci)) continue;
                sudah.add(kunci);

                kandidat.push({ judul, sumber: s.nama, url: it.link || it.url, kategori: s.kategori, ringkas: it.isi });
                masuk++;
            }
            console.log(`  ${s.nama.padEnd(13)} ${String(s.url).replace(/^https?:\/\/[^/]+/, "").padEnd(34)} +${masuk}`);
        } catch (e) {
            console.log(`  ${s.nama.padEnd(13)} ❌ ${e.message.slice(0, 40)}`);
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
            if (h && Array.isArray(h.paragraf) && h.paragraf.length >= 3) {
                paragraf = h.paragraf;
            } else if (h && h.teks) {
                paragraf = String(h.teks).split(/\n{2,}/);
            }
        } catch (e) { /* pakai ringkasan */ }

        paragraf = paragraf
            .map((p) => bersihTeks(p))
            .filter((p) => p && !bukanIsi(p));

        let panjang = paragraf.join(" ").length;

        if (panjang < 1200) {
            const cadangan = String(k.ringkas || "").split(/\n{2,}/).map(bersihTeks).filter((p) => p && !bukanIsi(p));
            if (cadangan.join(" ").length > panjang) {
                paragraf = cadangan;
                panjang = paragraf.join(" ").length;
            }
        }

        if (panjang < 1200) {
            console.log(`  ⚠  pendek (${panjang}): ${k.judul.slice(0, 48)}`);
            continue;
        }

        siap.push({
            judul: k.judul,
            paragraf,
            panjang,
            sumber: k.sumber,
            url: k.url,
            kategori: k.kategori
        });
    }

    console.log(`\n  ── SIAP: ${siap.length} berita ──\n`);
    for (const s of siap) {
        console.log(`  ${s.judul.slice(0, 68)}`);
        console.log(`      ${s.panjang} karakter | ${s.paragraf.length} paragraf | ${s.sumber}`);
    }

    if (MODE_UJI) {
        console.log(`\n  (mode uji -- tidak disimpan)\n`);
        return;
    }

    fs.writeFileSync(BERKAS, JSON.stringify(siap, null, 2), "utf8");
    console.log(`\n  💾 ${BERKAS}  (${siap.length} berita)\n`);
})().catch((e) => console.log("  ❌ " + e.message));
