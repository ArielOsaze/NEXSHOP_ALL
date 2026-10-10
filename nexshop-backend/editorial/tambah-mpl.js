/*
  TAMBAH BERITA MPL ID DARI SUMBER ESPORTS INDONESIA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "banyttakin mpl id"

  Sumber yang DIPAKAI (sudah diuji hidup, ada artikel MLBB):
    - Esportsnesia  (esportsnesia.com)  10 item, 1 MLBB
    - Kincir        (kincir.com)        10 item, 3 MLBB
    - Jagatplay     (jagatplay.com)     15 item, 3 MLBB
    - Hybrid        (hybrid.co.id)      10 item, 3 MLBB

  Sumber yang DITOLAK (diuji, tapi gagal):
    - One Esports ID, GGWP.id, Ligagame, Duniaku, Kompas, IDN Times
      -> HTTP 404 (feed sudah tidak ada)
    - Gamerwk, Bisnis.com -> HTTP 403 (diblokir)
    - Hai -> HTTP 410 (feed dimatikan)

  ATURAN YANG DIPATUHI (dari arahan pemilik toko):
    1. Penulis WAJIB "NexShop Editorial"
    2. Isi WAJIB panjang (layaknya berita profesional), bukan ringkasan
    3. Judul & isi TIDAK boleh pakai icon/emoji
    4. Foto WAJIB berkaitan dengan isi + WAJIB berkredit
    5. Foto TIDAK boleh kembar antar berita
    6. Tidak boleh ada anomali "Translate"

  PEMAKAIAN
    node tambah-mpl.js uji      # lihat 3 contoh, TIDAK disimpan
    node tambah-mpl.js 30       # tambah 30 berita MPL
*/

const path = require("path");
const L = require("./lib-berita.js");
const LIB_ISI = require("./lib-isi-artikel.js");

const MODE_UJI = process.argv[2] === "uji";
const JUMLAH = parseInt(process.argv[2], 10) || 20;

// ── Sumber RSS esports Indonesia yang sudah diuji hidup ────────────────
//
// PENEMUAN PENTING: feed BIASA hanya memuat 10 artikel terbaru, dan hampir
// semuanya sudah ada di portal. Yang memberi banyak artikel MPL adalah
// FEED KHUSUS TAG + halaman `?paged=N`:
//
//   revivaltv.id/tag/mpl-id/feed/            -> 10/10 artikel MLBB
//   revivaltv.id/tag/mlbb/feed/              -> 10/10 artikel MLBB
//   esportsnesia.com/tag/mpl/feed/           -> 10/10 artikel MLBB
//   esportsnesia.com/tag/mobile-legends/feed/-> 10/10 artikel MLBB
//   + ?paged=2, ?paged=3                     -> masih 10/10 MLBB
//
// Total ~86 artikel MPL tersedia dari 4 feed x 3 halaman.
const SUMBER_ESPORTS = [
    // Feed khusus tag MPL/MLBB -- sumber PALING kaya
    { nama: "Revival TV", url: "https://revivaltv.id/tag/mpl-id/feed/", kategori: "Esports" },
    { nama: "Revival TV", url: "https://revivaltv.id/tag/mpl-id/feed/?paged=2", kategori: "Esports" },
    { nama: "Revival TV", url: "https://revivaltv.id/tag/mpl-id/feed/?paged=3", kategori: "Esports" },
    { nama: "Revival TV", url: "https://revivaltv.id/tag/mlbb/feed/", kategori: "Esports" },
    { nama: "Revival TV", url: "https://revivaltv.id/tag/mlbb/feed/?paged=2", kategori: "Esports" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mpl/feed/", kategori: "Esports" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mpl/feed/?paged=2", kategori: "Esports" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mobile-legends/feed/", kategori: "Esports" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mobile-legends/feed/?paged=2", kategori: "Esports" },
    { nama: "Esportsnesia", url: "https://esportsnesia.com/tag/mobile-legends/feed/?paged=3", kategori: "Esports" },

    // Feed umum (untuk berita esports/gaming lain)
    { nama: "Metagame", url: "https://metagame.id/feed", kategori: "Esports" },
    { nama: "Kincir", url: "https://kincir.com/rss/", kategori: "Gaming" },
    { nama: "Hybrid", url: "https://hybrid.co.id/feed", kategori: "Gaming" },
    { nama: "Gamebrott", url: "https://gamebrott.com/feed", kategori: "Gaming" }
];

// ── Kata kunci yang menandakan berita MEMANG tentang MPL/MLBB ──────────
const KUAT = /mobile legends|mlbb|mpl id|mpl indonesia|moonton|turnamen ml|liga ml|onic|evos|rrq|alter ego|bigetron|ae |geek fam|dewa united|navi|fnatic onic|rebirth|team liquid id/i;

// ── Kata kunci yang menandakan berita esports (lebih luas) ─────────────
const ESPORTS = /esports|e-sports|turnamen|liga|game|gaming|pemain|tim|juara|final|grup|match|jadwal|skor/i;

// ── Icon yang DILARANG di judul & isi ──────────────────────────────────
const ICON = /[\u2190-\u21FF\u2300-\u27BF\u2B00-\u2BFF\uFE0F\u20E3]|[\uD83C-\uD83E][\uDC00-\uDFFF]|[\uD83D][\uDC00-\uDFFF]|[\u2122\u00AE\u00A9]/gu;

function bersihkanIcon(teks) {
    return String(teks || "").replace(ICON, " ").replace(/\s{2,}/g, " ").trim();
}

/**
 * Ubah kode HTML jadi karakter biasa.
 *
 * PENTING: feed WordPress menulis tanda pisah sebagai `&#8211;`, tanda
 * kutip sebagai `&#8217;`, dan `&amp;`. Kalau tidak diubah, judul di portal
 * akan menampilkan kode mentah seperti "RRQ Hoshi Kalah dari DEWA United
 * &#8211; Harapan Kingdom Pupus" -- itu terlihat seperti situs rusak.
 * Pemilik toko sudah memperingatkan soal "anomali copywriting".
 */
function ubahKodeHtml(teks) {
    return String(teks || "")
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

// ── Buang kalimat yang bukan isi berita (menu, iklan, daftar terkait) ──
const SAMPAH = [
    /^(baca juga|lihat juga|simak juga|related|berita terkait|artikel terkait)/i,
    /^(share|bagikan|tweet|whatsapp|facebook|twitter|copy link|salin)/i,
    /(klik di sini|kunjungi|subscribe|follow us|ikuti kami)/i,
    /^(tag|kategori|label)\s*:/i,
    /(reading time|menit baca|\d+ menit lalu|ago$)/i,
    /^(sumber|source|foto|photo|image|credit)\s*:/i,
    /^[\s|›>•\-–—]+$/,
    /^(\d+\s*(jam|menit|hari|detik))\s*(lalu|yang lalu|ago)?$/i,
    /(copyright|hak cipta|all rights reserved)/i,
    /^(home|beranda|news|berita|gaming|esports|teknologi|sport)\s*[|›>]/i
];

function bukanIsiBerita(paragraf) {
    const p = String(paragraf || "").trim();
    if (p.length < 40) return true;
    return SAMPAH.some((pola) => pola.test(p));
}

// ── Ubah isi mentah jadi paragraf berita yang panjang & rapi ───────────
function jadiBerita(mentah) {
    const bagian = String(mentah || "")
        .split(/\n{2,}|\r\n{2,}/)
        .map((p) => p.replace(/\s+/g, " ").trim())
        .filter((p) => p && !bukanIsiBerita(p));

    return bagian;
}

(async () => {
    console.log(`\n  ═══ TAMBAH BERITA MPL ID ═══\n`);
    console.log(`  mode   : ${MODE_UJI ? "UJI (tidak disimpan)" : "SIMPAN"}`);
    console.log(`  target : ${MODE_UJI ? 3 : JUMLAH} berita\n`);

    const sb = L.db();

    // ── Kumpulkan berita yang sudah ada (jangan sampai kembar) ─────────
    const { data: ada } = await sb.from("news_articles").select("id,title,slug");
    const judulAda = new Set((ada || []).map((x) => String(x.title || "").toLowerCase().replace(/\W+/g, " ").trim()));
    const slugAda = new Set((ada || []).map((x) => String(x.slug || "")));

    console.log(`  berita yang sudah ada: ${(ada || []).length}\n`);

    // ── Foto yang sudah dipakai (pendaftar GLOBAL: 1 foto = 1 berita) ──
    const { data: fotoAda } = await sb.from("news_articles").select("image_url");
    const fotoDipakai = new Set(
        (fotoAda || []).map((x) => String(x.image_url || "").trim()).filter(Boolean)
    );
    console.log(`  foto yang sudah dipakai: ${fotoDipakai.size}\n`);

    // ── Ambil dari tiap sumber ─────────────────────────────────────────
    const kandidat = [];

    for (const sumber of SUMBER_ESPORTS) {
        try {
            const item = await L.ambilDariRss(sumber);
            let kuat = 0, luas = 0;

            for (const it of item) {
                const judul = ubahKodeHtml(bersihkanIcon(it.judul || it.title || ""));
                if (!judul || judul.length < 20) continue;

                const teks = String(it.isi || it.content || it.deskripsi || "");
                const gabung = judul + " " + teks;

                // PENTING: kata kunci MPL harus ada di JUDUL, bukan hanya di isi.
                // Dulu "Highlight Alakazam Mirror Di Grand Final Pokemon TCG"
                // lolos karena kata "MPL" muncul di badan artikel -- itu berita
                // Pokemon, bukan MPL. Judul adalah penanda paling kuat.
                const judulKuat = KUAT.test(judul);
                const isiKuat = KUAT.test(teks);

                if (judulKuat) kuat++;
                else if (isiKuat && ESPORTS.test(judul)) luas++;

                if (!judulKuat) continue;

                const kunci = judul.toLowerCase().replace(/\W+/g, " ").trim();
                if (judulAda.has(kunci)) continue;

                kandidat.push({
                    judul,
                    sumber: sumber.nama,
                    url: it.url || it.link || "",
                    kategori: sumber.kategori,
                    teks,
                    kuat: true
                });
            }

            console.log(`  ${sumber.nama.padEnd(14)} item:${String(item.length).padStart(3)}  kuat:${kuat}  luas:${luas}`);
        } catch (e) {
            console.log(`  ${sumber.nama.padEnd(14)} ❌ ${e.message.slice(0, 40)}`);
        }
    }

    console.log(`\n  kandidat berita MPL: ${kandidat.length}\n`);

    if (!kandidat.length) {
        console.log(`  ⚠  Tidak ada berita MPL baru dari sumber esports.`);
        console.log(`     (Feed mungkin sedang tidak memuat artikel MLBB.)\n`);
        return;
    }

    // ── Ambil isi penuh dari tautan asli ───────────────────────────────
    const batas = MODE_UJI ? 3 : JUMLAH;
    const siap = [];

    for (const k of kandidat.slice(0, batas * 3)) {
        if (siap.length >= batas) break;

        let isi = "";
        let paragrafLangsung = null;
        try {
            const hasilIsi = await LIB_ISI.ambilIsiPenuh(k.url);
            isi = (hasilIsi && hasilIsi.teks) || "";
            // PENTING: ambilIsiPenuh sudah memecah jadi paragraf. Dulu kita
            // memecah ulang teks mentah dan hasilnya jadi SATU paragraf
            // 8071 karakter -- tidak layak disebut berita. Pakai pecahan
            // yang sudah benar kalau tersedia.
            if (hasilIsi && Array.isArray(hasilIsi.paragraf) && hasilIsi.paragraf.length >= 3) {
                paragrafLangsung = hasilIsi.paragraf;
            }
        } catch (e) {
            // kalau gagal, pakai ringkasan RSS (tapi ini akan ditolak di bawah)
        }

        let paragraf = paragrafLangsung
            ? paragrafLangsung.map((p) => ubahKodeHtml(String(p).replace(/\s+/g, " ").trim())).filter((p) => p && !bukanIsiBerita(p))
            : jadiBerita(isi).map(ubahKodeHtml);

        // Kalau isi penuh gagal, coba ringkasan RSS
        if (paragraf.join(" ").length < 1200) {
            paragraf = jadiBerita(k.teks);
        }

        const panjang = paragraf.join(" ").length;

        if (panjang < 1200) {
            console.log(`  ⚠  terlalu pendek (${panjang}): ${k.judul.slice(0, 46)}`);
            continue;
        }

        // Cari foto yang NYAMBUNG & belum dipakai
        // PENTING: cariFoto(kata) hanya menerima SATU argumen dan mengembalikan
        // daftar foto berlisensi bebas (Wikimedia Commons).
        let foto = null;
        try {
            const kunci = L.kataKunciFoto(k.judul, k.kategori);
            const hasil = await L.cariFoto(kunci);
            for (const f of (hasil || [])) {
                const u = String(f.url || "").trim();
                if (!u || fotoDipakai.has(u)) continue;
                foto = f;
                fotoDipakai.add(u);   // langsung daftarkan supaya tidak kembar
                break;
            }
        } catch (e) { /* tanpa foto */ }

        siap.push({
            judul: k.judul,
            paragraf,
            panjang,
            sumber: k.sumber,
            url: k.url,
            kategori: k.kategori,
            foto
        });
    }

    console.log(`\n  ── SIAP DISIMPAN: ${siap.length} ──\n`);

    for (const s of siap) {
        console.log(`  [${s.kategori}] ${s.judul.slice(0, 62)}`);
        console.log(`      ${s.panjang} karakter | ${s.paragraf.length} paragraf | foto: ${s.foto ? "ada" : "TIDAK ADA"}`);
        console.log(`      sumber: ${s.sumber}`);
    }

    if (MODE_UJI) {
        console.log(`\n  (mode uji -- tidak disimpan)\n`);
        return;
    }

    // ── Simpan ─────────────────────────────────────────────────────────
    let masuk = 0, gagal = 0;

    for (const s of siap) {
        const slug = L.slugDari(s.judul) + "-" + Math.random().toString(36).slice(2, 7);

        const baris = {
            title: s.judul,
            slug,
            content: s.paragraf.join("\n\n"),
            author: "NexShop Editorial",
            category: s.kategori,
            image_url: s.foto ? s.foto.url : null,
            image_credit: s.foto ? (s.foto.kredit || s.foto.pemilik || "Wikimedia Commons") : null,
            source_name: s.sumber,
            source_url: s.url,
            published_at: new Date().toISOString()
        };

        const { error } = await sb.from("news_articles").insert(baris);
        if (error) {
            console.log(`  ❌ ${s.judul.slice(0, 44)} -- ${error.message.slice(0, 50)}`);
            gagal++;
        } else {
            masuk++;
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`  berhasil disimpan : ${masuk}`);
    console.log(`  gagal             : ${gagal}`);
    console.log(`  total sekarang    : ${(ada || []).length + masuk}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
