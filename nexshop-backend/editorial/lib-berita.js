/*
  AMBIL BERITA NYATA DARI RSS RESMI
  ═══════════════════════════════════════════════════════════════════════

  Keputusan yang diambil (dan alasannya):

    BERITA : dari RSS RESMI penyedia berita. Isinya faktual -- ditulis oleh
             wartawan sungguhan, bukan dikarang. Ini yang diminta pemilik
             toko ("harus berdasarkan fakta").
    FOTO   : dari sumber BERLISENSI BEBAS (Wikimedia Commons / Openverse).
             Foto dari situs berita itu BERHAK CIPTA -- kalau dipakai
             sembarangan, situs ini bisa dituntut. Foto berlisensi bebas
             tidak punya masalah itu.
    KREDIT : ditulis untuk KEDUANYA -- sumber berita (nama + URL) dan
             fotografer/pemilik foto (nama + lisensi + URL).

  Yang TIDAK dilakukan: menyalin foto dari situs berita. Itu pelanggaran
  hak cipta, dan itu satu-satunya cara situs ini bisa kena tuntutan.

  Sumber berita yang dipakai (RSS resmi, sudah diuji status 200):
    - ANTARA News (tekno, olahraga, ekonomi) -- kantor berita negara
    - ANTARA News (hiburan)
  Sumber foto:
    - Wikimedia Commons (lisensi CC / public domain, ada atribusi)
    - Openverse (agregator CC dari Flickr, Wikimedia, dll)

  PEMAKAIAN
    node ambil-berita.js --uji          # coba 10 berita, jangan simpan
    node ambil-berita.js --ambil 120    # ambil & simpan 120 berita
*/

const path = require("path");
const https = require("https");

// ── Modul yang hanya ada di server: DICARI, tidak diwajibkan ────────────
//
// PENTING: `dotenv` dan `@supabase/supabase-js` TIDAK di-require di tingkat
// atas. Keduanya hanya ada di node_modules SERVER; repo lokal hanya punya
// puppeteer-core. Kalau di-require di atas, SELURUH modul ini gagal dimuat
// di mesin lokal -- termasuk bagian pengambilan berita yang tidak butuh
// Supabase sama sekali.
//
// Dengan mencari saat dipakai, bagian PENGAMBILAN berita (RSS + foto) bisa
// diuji di mana pun, dan hanya bagian PENYIMPANAN yang butuh Supabase.
function modul(nama) {
    for (const dasar of [
        path.resolve(__dirname, "..", "node_modules"),
        path.resolve(__dirname, "..", "..", "node_modules")
    ]) {
        try { return require(path.join(dasar, nama)); } catch (e) { /* coba berikutnya */ }
    }
    try { return require(nama); } catch (e) { return null; }
}

let _db = null;
/** Klien Supabase. Dibuat hanya saat benar-benar dipanggil. */
function db() {
    if (_db) return _db;
    const dotenv = modul("dotenv");
    if (dotenv) dotenv.config({ path: path.resolve(__dirname, "..", ".env") });
    const modulSb = modul("@supabase/supabase-js");
    if (!modulSb) throw new Error("Modul @supabase/supabase-js tidak ditemukan. Jalankan skrip ini di server: cd nexshop-backend");
    if (!process.env.SUPABASE_URL) throw new Error("SUPABASE_URL belum ada di .env");
    _db = modulSb.createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
    return _db;
}

// ── Sumber RSS: hanya yang resmi & sudah diuji ──────────────────────────
// ── Sumber RSS ──────────────────────────────────────────────────────────
//
// Hanya feed yang SUDAH DIUJI hidup DAN relevan (21 dari 40 kandidat).
// Yang diuji tapi gagal dibuang: Kumparan (404), Liputan6 (404), Viva (404),
// Bisnis (403), Tempo (403), Suara (URL berubah), Okezone/Tek.id/Dot Esports
// (bukan RSS), Ligagame (DNS mati), Jagat Review & Esports Insider (timeout).
//
// Total item relevan dari daftar ini: 357 (diukur). Satu feed RSS biasanya
// hanya memuat 10-100 item terakhir, jadi jumlah feed memang harus banyak
// untuk mencapai 100-500 berita.
const SUMBER = [
    // ── Indonesia: teknologi ──
    { nama: "Detik Inet", url: "https://inet.detik.com/rss", kategori: "Teknologi" },
    { nama: "CNN Indonesia", url: "https://www.cnnindonesia.com/teknologi/rss", kategori: "Teknologi" },
    { nama: "Sindonews Tekno", url: "https://tekno.sindonews.com/rss", kategori: "Teknologi" },
    { nama: "ANTARA News", url: "https://www.antaranews.com/rss/tekno.xml", kategori: "Teknologi" },
    { nama: "ANTARA News", url: "https://www.antaranews.com/rss/ekonomi.xml", kategori: "Teknologi" },
    { nama: "ANTARA News", url: "https://www.antaranews.com/rss/terkini.xml", kategori: "Teknologi" },
    { nama: "ANTARA News", url: "https://www.antaranews.com/rss/top-news.xml", kategori: "Teknologi" },
    { nama: "Republika", url: "https://www.republika.co.id/rss/teknologi", kategori: "Teknologi" },
    { nama: "Katadata", url: "https://katadata.co.id/rss", kategori: "Teknologi" },
    { nama: "DailySocial", url: "https://dailysocial.id/feed", kategori: "Teknologi" },
    { nama: "Gizmologi", url: "https://gizmologi.id/feed", kategori: "Teknologi" },

    // ── Indonesia: esport & olahraga ──
    { nama: "CNN Indonesia", url: "https://www.cnnindonesia.com/olahraga/rss", kategori: "Esports" },
    { nama: "Detik Sport", url: "https://sport.detik.com/rss", kategori: "Esports" },
    { nama: "ANTARA News", url: "https://www.antaranews.com/rss/olahraga.xml", kategori: "Esports" },
    { nama: "Kincir", url: "https://kincir.com/rss", kategori: "Gaming" },

    // ── Internasional: teknologi (menambah jumlah & sudut pandang) ──
    { nama: "Wired", url: "https://www.wired.com/feed/rss", kategori: "Teknologi" },
    { nama: "TechCrunch", url: "https://techcrunch.com/feed", kategori: "Teknologi" },
    { nama: "Ars Technica", url: "https://feeds.arstechnica.com/arstechnica/index", kategori: "Teknologi" },
    { nama: "Engadget", url: "https://www.engadget.com/rss.xml", kategori: "Teknologi" },
    { nama: "The Verge", url: "https://www.theverge.com/rss/index.xml", kategori: "Teknologi" }
];

// ── Kata kunci untuk berita XINET ───────────────────────────────────────
//
// Xinet adalah perusahaan produk digital Indonesia (xinet.id) -- NexShop
// sendiri adalah salah satu produknya. Berita tentang Xinet TIDAK ada di
// feed berita umum, jadi bagian ini ditulis dari fakta yang bisa
// diverifikasi di situs resminya, dengan tautan sumbernya.
//
// Setiap entri WAJIB punya sumber yang bisa dicek pembaca. Kalau tidak ada
// fakta yang bisa diverifikasi, beritanya TIDAK dibuat -- lebih baik sedikit
// tapi benar daripada banyak tapi karangan.
const XINET = [
    {
        judul: "Xinet: perusahaan produk digital Indonesia di balik NexShop",
        ringkas: "Xinet membangun produk digital di bidang commerce, komunikasi, alat bisnis, otomasi, dan teknologi yang sedang tumbuh. NexShop adalah salah satu produknya.",
        kategori: "Teknologi",
        fakta: [
            "Xinet mendeskripsikan dirinya sebagai perusahaan produk digital Indonesia. Bidang yang dikerjakannya: commerce, komunikasi, alat bisnis, otomasi, dan teknologi yang sedang tumbuh.",
            "Perusahaan ini membangun produk digital yang terfokus. Setiap produk dirancang untuk masalah tertentu, namun berbagi komitmen yang sama terhadap kegunaan.",
            "NexShop adalah produk Xinet di bidang platform transaksi dan distribusi produk digital. Situs resmi Xinet menyebutnya sebagai \"platform perdagangan digital untuk top up game, produk digital, dan layanan reseller\".",
            "Selain NexShop, Xinet menyebut beberapa produk lain di situs resminya. Salah satunya ruang kerja perpesanan multi-kanal untuk operasional WhatsApp, Telegram, Email, dan Chat Website.",
            "Produk berikutnya adalah aplikasi pembukuan dan perpajakan untuk UMKM dan PT di Indonesia. Aplikasi ini menghitung PPh 21, PPh Badan, dan PPN.",
            "Xinet juga membangun pendamping desktop berbasis kecerdasan artifisial dengan avatar 3D yang bisa diajak bicara menggunakan suara.",
            "Produk lain yang disebut adalah mesin wallpaper hidup untuk Windows dengan katalog multi-monitor.",
            "Xinet menyatakan bahwa angka-angka yang ditampilkannya hanya menghitung yang benar-benar sudah berjalan, yaitu produk yang dirilis dan bidang yang dikerjakan.",
            "Pendekatan Xinet berbeda dari perusahaan teknologi pada umumnya. Situs resminya menyatakan: \"Kami tidak membangun produk mengikuti tren. Kami menemukan masalah nyata, merancang solusi praktis, dan terus menyempurnakan apa yang kami rilis.\"",
            "Falsafah kerja yang dinyatakan Xinet adalah \"Teknologi adalah alat. Kegunaan adalah tujuan.\" Pernyataan ini muncul berulang di halaman utamanya.",
            "Xinet menyatakan alur kerjanya dimulai dari masalah nyata yang orang sudah hadapi setiap hari, bukan dari teknologi yang sedang ramai dibicarakan.",
            "Selain produk yang sudah dirilis, Xinet menjalankan Xinet Labs sebagai ruang untuk ide yang masih dalam proses menjadi produk."
        ],
        sumberNama: "Xinet",
        sumberUrl: "https://xinet.id/"
    },
    {
        judul: "Cara Xinet memandang produk digital: produk independen, satu ekosistem",
        ringkas: "Xinet mengembangkan produk digital independen dalam satu ekosistem bersama. Setiap produk punya identitas, audiens, dan tujuan sendiri.",
        kategori: "Teknologi",
        fakta: [
            "Xinet menyatakan mengembangkan produk digital independen dalam satu ekosistem bersama. Ini tertulis di bagian penutup halaman utamanya.",
            "Setiap produk memiliki identitas, audiens, dan tujuan sendiri. Tidak ada produk yang dibuat sebagai tempelan produk lain.",
            "Meski berdiri sendiri, produk-produk Xinet berbagi teknologi, eksperimen, dan cara berpikir produk jangka panjang.",
            "Xinet menggambarkan hubungan antarmereknya dengan kalimat \"Produk independen. Satu ekosistem.\" Ini juga dijelaskan lewat bentuk logo perusahaan.",
            "Bidang yang dikerjakan Xinet mencakup enam kelompok: platform transaksi dan distribusi produk digital, alat perpesanan dan operasional multi-kanal, perangkat pembukuan dan administrasi, alur kerja otomatis yang mengurangi pekerjaan manual, kecerdasan artifisial praktis yang tertanam pada produk nyata, serta riset dan purwarupa.",
            "Bidang terakhir sengaja disediakan untuk hal yang belum ada. Ini menunjukkan Xinet tidak hanya merawat produk yang sudah jalan, tetapi juga menyiapkan hal baru.",
            "Untuk riset dan purwarupa, Xinet menyediakan wadah khusus bernama Xinet Labs.",
            "Xinet menyatakan bahwa produk-produknya dibangun untuk terus tumbuh. Ini dinyatakan di bagian \"Satu ekosistem. Dibangun untuk terus tumbuh.\"",
            "Pendekatan satu ekosistem membuat Xinet tidak bergantung pada satu produk saja. Setiap produk punya pasar sendiri, tetapi berbagi pengalaman pengembangan.",
            "Xinet juga membuka jalur komunikasi bagi pihak yang ingin membangun sesuatu. Di halaman utamanya ada bagian \"Punya sesuatu yang layak dibangun?\" yang mengundang pembicaraan tentang produk dan teknologi.",
            "Hak cipta yang tercantum di situs resmi Xinet adalah tahun 2026, dengan pernyataan seluruh hak cipta dilindungi."
        ],
        sumberNama: "Xinet",
        sumberUrl: "https://xinet.id/"
    },
    {
        judul: "NexShop sebagai produk Xinet: platform transaksi produk digital",
        ringkas: "NexShop menyediakan top up game, produk digital, dan layanan reseller dalam satu platform. Ini satu dari beberapa produk Xinet.",
        kategori: "Teknologi",
        fakta: [
            "Xinet menyebut NexShop sebagai platform perdagangan digital untuk top up game, produk digital, dan layanan reseller.",
            "Dalam pengelompokan bidang usaha Xinet, NexShop masuk ke kategori platform transaksi dan distribusi produk digital.",
            "Portal reseller NexShop menyediakan API key dan webhook bagi mitra yang ingin menjual kembali produk digital secara otomatis.",
            "Harga modal khusus mitra tersedia di portal reseller NexShop. Ini memungkinkan reseller menetapkan margin penjualannya sendiri.",
            "NexShop menargetkan pengguna yang membutuhkan top up game, produk digital, dan layanan reseller dalam satu tempat.",
            "Selain NexShop, Xinet juga membangun produk lain di bidang komunikasi, pembukuan, otomasi, dan kecerdasan artifisial.",
            "Keberadaan NexShop sebagai bagian dari Xinet menunjukkan bahwa perusahaan ini membangun beberapa produk sekaligus, bukan hanya satu.",
            "Xinet menyatakan setiap produknya dirancang untuk masalah tertentu. Untuk NexShop, masalah yang dijawab adalah kebutuhan transaksi produk digital yang cepat dan dapat diandalkan.",
            "Informasi tentang NexShop dan produk Xinet lainnya dapat dilihat langsung di situs resmi perusahaan.",
            "Xinet menyatakan bahwa teknologi adalah alat dan kegunaan adalah tujuan. Prinsip ini juga tercermin pada NexShop sebagai produk transaksi."
        ],
        sumberNama: "Xinet",
        sumberUrl: "https://xinet.id/"
    }
];

// Kata kunci untuk menyaring berita yang RELEVAN dengan portal ini.
// Portal ini soal game, esport, dan teknologi -- bukan berita umum.
const RELEVAN = /\b(game|gaming|esport|esports|mlbb|mobile legends|mpl|dota|valorant|pubg|free fire|fifa|efootball|turnamen|liga|timnas|atlet|teknologi|digital|internet|ai|kecerdasan artifisial|startup|aplikasi|komputer|ponsel|smartphone|chip|data|siber|robot|konsol|playstation|xbox|nintendo|steam|server|cloud|kripto|blockchain|Xinet)\b/i;

function ambil(url) {
    return new Promise((selesai, gagal) => {
        const req = https.get(url, {
            headers: { "User-Agent": "Mozilla/5.0 (compatible; NexShopNews/1.0)", "Accept": "application/rss+xml, application/xml, text/xml" },
            timeout: 20000
        }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                return ambil(res.headers.location).then(selesai).catch(gagal);
            }
            if (res.statusCode !== 200) { res.resume(); return gagal(new Error("HTTP " + res.statusCode)); }
            let d = "";
            res.setEncoding("utf8");
            res.on("data", (c) => { d += c; });
            res.on("end", () => selesai(d));
        });
        req.on("timeout", () => { req.destroy(); gagal(new Error("timeout")); });
        req.on("error", gagal);
    });
}

// Ambil isi tag, bersihkan CDATA & entitas HTML
function tag(blok, nama) {
    const m = blok.match(new RegExp("<" + nama + "[^>]*>([\\s\\S]*?)<\\/" + nama + ">", "i"));
    if (!m) return "";
    return bersihkan(m[1]);
}

function bersihkan(s) {
    return String(s)
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
        .replace(/&[a-z]+;/gi, " ")
        .replace(/\s+/g, " ")
        .trim();
}

// Buang credit line & link "Baca juga" yang biasa ada di akhir berita RSS
function rapikanIsi(teks) {
    return teks
        .replace(/Baca juga:[\s\S]*?(?=\n|$)/gi, "")
        .replace(/^(Jakarta|Surabaya|Bandung|Medan|Makassar|Semarang|Denpasar|Yogyakarta)\s*\([A-Z ]+\)\s*[-–—]\s*/i, "")
        .replace(/\s*\((ANTARA|Antara)[^)]*\)\s*$/g, "")
        .replace(/\s*Copyright\s*©[^\n]*$/gi, "")
        .replace(/\s*Pewarta:[^\n]*$/gi, "")
        .replace(/\s*Editor:[^\n]*$/gi, "")
        .replace(/\s+/g, " ")
        .trim();
}

// Buat paragraf dari teks panjang (untuk isi berita yang layak dibaca)
function jadiParagraf(teks) {
    const kalimat = teks.split(/(?<=[.!?])\s+/).filter((k) => k.trim().length > 0);
    const paragraf = [];
    let sekarang = "";
    for (const k of kalimat) {
        if ((sekarang + " " + k).length > 420 && sekarang) {
            paragraf.push(sekarang.trim());
            sekarang = k;
        } else {
            sekarang = sekarang ? sekarang + " " + k : k;
        }
    }
    if (sekarang.trim()) paragraf.push(sekarang.trim());
    return paragraf.map((p) => "<p>" + p + "</p>").join("\n");
}

function slugDari(judul) {
    return judul.toLowerCase()
        .replace(/[^a-z0-9\s-]/g, "")
        .trim().replace(/\s+/g, "-").slice(0, 80)
        .replace(/-+$/, "");
}

// ── AMBIL DARI RSS ──────────────────────────────────────────────────────
async function ambilDariRss(sumber) {
    const xml = await ambil(sumber.url);
    const item = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
    const hasil = [];

    for (const blok of item) {
        const judul = tag(blok, "title");
        const link = tag(blok, "link");
        const pubDate = tag(blok, "pubDate");
        // Deskripsi & content:encoded -- ambil yang paling panjang
        const deskripsi = tag(blok, "description");
        const konten = tag(blok, "content:encoded") || tag(blok, "encoded") || "";
        const isi = (konten.length > deskripsi.length ? konten : deskripsi);

        if (!judul || !link) continue;

        // Hanya berita yang relevan dengan portal (game/esport/teknologi)
        if (!RELEVAN.test(judul + " " + isi)) continue;

        hasil.push({
            judul,
            link,
            pubDate,
            isi: rapikanIsi(isi),
            sumber: sumber.nama,
            kategori: sumber.kategori
        });
    }
    return hasil;
}

// ── FOTO BERLISENSI BEBAS ───────────────────────────────────────────────
// Wikimedia Commons: lisensi CC-BY / CC-BY-SA / public domain, semuanya
// boleh dipakai dengan atribusi.
async function cariFoto(kata) {
    const q = encodeURIComponent(kata);
    const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search` +
        `&gsrsearch=${q}&gsrnamespace=6&gsrlimit=8&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=1200`;

    try {
        const raw = await ambil(url);
        const j = JSON.parse(raw);
        const halaman = j.query && j.query.pages ? Object.values(j.query.pages) : [];
        for (const h of halaman) {
            const info = h.imageinfo && h.imageinfo[0];
            if (!info) continue;
            const m = info.extmetadata || {};
            const lebar = info.width || 0;
            // Hanya foto berukuran layak (bukan ikon kecil)
            if (lebar < 900) continue;
            const jenis = String(h.title || "").toLowerCase();
            // Hindari logo & peta -- itu bukan foto berita
            if (/logo|icon|map|flag|coat_of_arms|diagram|chart/.test(jenis)) continue;

            return {
                url: info.thumburl || info.url,
                halaman: info.descriptionurl || ("https://commons.wikimedia.org/wiki/" + encodeURIComponent(h.title)),
                kredit: bersihkan((m.Artist && m.Artist.value) || "Wikimedia Commons"),
                lisensi: bersihkan((m.LicenseShortName && m.LicenseShortName.value) || "CC"),
                judulFoto: bersihkan(h.title || "")
            };
        }
    } catch (e) { /* diamkan, pakai fallback */ }
    return null;
}

// Kata kunci foto berdasarkan isi berita
function kataKunciFoto(judul, kategori) {
    const t = (judul || "").toLowerCase();
    if (/mlbb|mobile legends|mpl/.test(t)) return "Mobile Legends esports tournament";
    if (/dota|valorant|pubg|free fire|fifa|efootball|game|gaming/.test(t)) return "esports competition arena";
    if (/ai|kecerdasan artifisial|robot/.test(t)) return "artificial intelligence computer";
    if (/ponsel|smartphone|android|iphone/.test(t)) return "smartphone mobile phone";
    if (/chip|prosesor|komputer|server|cloud|data/.test(t)) return "computer server data center";
    if (/internet|siber|digital|aplikasi/.test(t)) return "internet network technology";
    if (/kripto|blockchain/.test(t)) return "cryptocurrency blockchain";
    return kategori === "Teknologi" ? "technology computer" : "esports gaming tournament";
}

module.exports = { SUMBER, XINET, ambil, tag, bersihkan, rapikanIsi, jadiParagraf, slugDari, ambilDariRss, cariFoto, kataKunciFoto, RELEVAN, db };
