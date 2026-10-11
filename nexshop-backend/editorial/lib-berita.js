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
        .trim().replace(/\s+/g, "-")
        // PENTING: gabungkan strip berulang jadi SATU dan buang strip di ujung.
        //
        // Judul clickbait memakai pola " - " (spasi-strip-spasi), mis.
        // "Coach Ady ... - Wajib Tahu". Tanpa dua baris di bawah, " - "
        // berubah jadi "---" (tiga strip). Tapi API mencari dengan
        // sanitizeSlug() yang MENGGABUNG strip berulang jadi satu, jadi
        // slug "---" TIDAK PERNAH ketemu -> halaman menampilkan
        // "Artikel Tidak Ditemukan" (69 berita kena).
        .replace(/-+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 80)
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

/**
 * Kata-kata bermakna dari sebuah teks.
 * Dipakai untuk MENCOCOKKAN nama berkas foto dengan judul berita.
 * Kata umum dibuang supaya "the", "dan", "yang" tidak dianggap kecocokan.
 */
const KATA_UMUM = new Set(["the", "and", "with", "for", "from", "this", "that", "will", "has", "have", "are",
    "was", "were", "new", "how", "why", "what", "after", "before", "over", "into", "its", "his", "her", "you",
    "your", "can", "not", "but", "all", "out", "get", "got", "make", "made", "said", "says", "one", "two",
    "first", "last", "best", "top", "more", "most", "now", "then", "than", "when", "where", "which", "who",
    "about", "against", "between", "during", "through", "file", "image", "photo", "jpg", "jpeg", "png", "gif",
    "svg", "px", "commons", "wikimedia", "crop", "version", "edit", "page", "page1", "scan", "doc", "document",
    "pdf", "djvu", "tif", "tiff", "webp", "upload", "original", "thumb", "thumbnail", "px",
    // kata umum bahasa Indonesia
    "yang", "dan", "dengan", "untuk", "dari", "tidak", "akan", "bisa", "sudah", "belum", "lebih", "paling",
    "juga", "saja", "adalah", "pada", "dalam", "ini", "itu", "kamu", "kita", "kami", "mereka", "dia", "apa",
    "siapa", "kapan", "dimana", "bagaimana", "kenapa", "mengapa", "harus", "wajib", "boleh", "jangan",
    "masih", "telah", "sedang", "baru", "lama", "besar", "kecil", "tinggi", "rendah", "naik", "turun",
    "sebuah", "oleh", "atau", "karena", "saat", "setelah", "seperti", "jadi", "banyak", "para", "bagi",
    "antar", "tahun", "hari", "kali", "orang", "anak", "hal", "cara", "mulai", "sampai", "hanya"]);

function kataBermakna(teks) {
    return String(teks || "").toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((k) => k.length > 3 && !KATA_UMUM.has(k));
}

/** Nama berkas dari URL Wikimedia, dibersihkan jadi kata-kata */
function kataDariNamaBerkas(url) {
    try {
        const bagian = String(url).split("/").pop().split("?")[0];
        const tanpaEkstensi = decodeURIComponent(bagian).replace(/\.(jpg|jpeg|png|gif|webp|svg|tif|tiff|pdf|djvu)$/i, "");
        return kataBermakna(tanpaEkstensi.replace(/^\d+px-/, ""));
    } catch (e) { return []; }
}

/**
 * Berapa banyak kata KATA KUNCI yang muncul di nama berkas foto.
 *
 * KENAPA KATA KUNCI, BUKAN JUDUL:
 * Nama berkas Wikimedia berbahasa Inggris ("Password_security_login.jpg"),
 * sedangkan judul berita berbahasa Indonesia ("Password Masih Jadi Celah").
 * Mencocokkan keduanya hampir selalu gagal -- diukur: 19 dari 20 berita
 * tidak dapat foto.
 *
 * Kata kunci pencarian sudah DIPILIH KHUSUS untuk berita itu (lihat
 * kataKunciFoto). Jadi kalau nama berkas memuat kata kunci tersebut,
 * berarti fotonya memang sesuai topik.
 */
function skorKecocokan(namaBerkas, kataKunci) {
    const kataFoto = new Set(kataDariNamaBerkas(namaBerkas));
    const daftar = Array.isArray(kataKunci) ? kataKunci : [kataKunci];
    let skor = 0;
    for (const frasa of daftar) {
        for (const k of kataBermakna(frasa)) {
            if (kataFoto.has(k)) skor += 1;
        }
    }
    return skor;
}

/**
 * Berkas yang BUKAN foto berita -- harus dibuang.
 *
 * DIUKUR: tanpa filter ini, berita "Pendanaan Startup Anjlok 94,8%" dapat
 * foto bernama "page1-960px-thumbnail.pdf" -- itu HALAMAN DOKUMEN, bukan
 * foto. Yang lain dapat peta, diagram, tanda tangan, atau scan buku.
 */
function bukanFoto(namaBerkas) {
    const n = String(namaBerkas).toLowerCase();
    // Ekstensi yang jelas bukan foto
    if (/\.(pdf|djvu|tif|tiff|svg|ogg|ogv|webm|mp4|mp3|wav|flac|stl|obj|zip)$/i.test(n)) return true;
    // Pola nama yang menandakan scan/dokumen/peta/diagram
    if (/\b(page|page\d|scan|scanned|document|doc\d|manuscript|book|volume|vol\d|issue|journal|magazine|newspaper|letter|poster|bill|receipt|form|template|blank|sample)\b/i.test(n)) return true;
    if (/\b(map|maps|atlas|chart|graph|diagram|schematic|blueprint|plan|drawing|sketch|logo|icon|symbol|seal|coat_of_arms|flag|banner|emblem|signature|autograph|stamp|coin|banknote|postage)\b/i.test(n)) return true;
    if (/\b(portrait_of|photograph_of_a?n?_?(old|historic)|engraving|lithograph|painting|drawing|illustration|cartoon|caricature)\b/i.test(n)) return true;
    // Nama yang menandakan bukan konten berita
    if (/\b(commons|wikimedia|wikipedia|wiki|meta|category|template|user|talk|help|portal|draft)\b/i.test(n)) return true;
    return false;
}

/**
 * Cari foto berlisensi bebas yang BENAR-BENAR berhubungan dengan berita.
 *
 * CARA KERJA (diperbaiki dari versi lama yang salah):
 *
 *   VERSI LAMA: ambil hasil PERTAMA dari pencarian, tanpa memeriksa apakah
 *   fotonya nyambung dengan judul. Akibatnya berita "AI ChatGPT Bisa Salah"
 *   dapat foto "LoL Worlds 2020 Stage" -- dan 98% berita dapat foto ngawur.
 *
 *   VERSI BARU:
 *     1. Ambil BANYAK kandidat (bukan satu) dari beberapa kata kunci
 *     2. Buang yang bukan foto (PDF, scan, peta, diagram, logo)
 *     3. Beri SKOR setiap kandidat: berapa kata judul yang muncul di
 *        nama berkasnya
 *     4. Pilih kandidat dengan skor TERTINGGI
 *     5. Kalau semua skornya 0 (tidak ada yang nyambung), kembalikan null --
 *        lebih baik tanpa foto daripada foto yang menyesatkan pembaca
 *
 * @param {string[]} kataKunci - daftar kata kunci, dari paling spesifik
 * @param {string} judul - judul berita, untuk mengukur kecocokan
 */
async function cariFotoCocok(kataKunci, judul) {   // `judul` disimpan untuk kompatibilitas pemanggil
    const daftar = Array.isArray(kataKunci) ? kataKunci : [kataKunci];
    const kandidat = [];
    const sudahAda = new Set();

    for (const kata of daftar) {
        const q = encodeURIComponent(kata);
        const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search` +
            `&gsrsearch=${q}&gsrnamespace=6&gsrlimit=25&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=1200`;
        try {
            const raw = await ambil(url);
            const j = JSON.parse(raw);
            const halaman = j.query && j.query.pages ? Object.values(j.query.pages) : [];
            for (const h of halaman) {
                const info = h.imageinfo && h.imageinfo[0];
                if (!info) continue;
                const nama = String(h.title || "");
                if (sudahAda.has(nama)) continue;
                sudahAda.add(nama);

                if ((info.width || 0) < 900) continue;          // bukan ikon kecil
                if (bukanFoto(nama)) continue;                   // bukan foto berita
                if (!/\.(jpg|jpeg|png|webp)$/i.test(nama)) continue;   // hanya format foto

                const m = info.extmetadata || {};
                kandidat.push({
                    url: info.thumburl || info.url,
                    halaman: info.descriptionurl || ("https://commons.wikimedia.org/wiki/" + encodeURIComponent(nama)),
                    kredit: bersihkan((m.Artist && m.Artist.value) || "Wikimedia Commons"),
                    lisensi: bersihkan((m.LicenseShortName && m.LicenseShortName.value) || "CC"),
                    judulFoto: bersihkan(nama),
                    // Skor dihitung dari SELURUH daftar kata kunci untuk
                    // berita ini, bukan dari judulnya. Judul berbahasa
                    // Indonesia tidak akan pernah cocok dengan nama berkas
                    // berbahasa Inggris -- diukur: 19/20 berita tanpa foto.
                    skor: skorKecocokan(nama, daftar)
                });
            }
        } catch (e) { /* lanjut ke kata kunci berikutnya */ }
        // Kalau sudah dapat kandidat berskor tinggi, tidak perlu lanjut
        if (kandidat.some((k) => k.skor >= 2)) break;
    }

    if (!kandidat.length) return null;

    // Pilih skor tertinggi. Kalau tidak ada satu pun yang punya kata sama
    // dengan judul (skor 0 semua), JANGAN pakai -- foto seperti itu yang
    // membuat pembaca salah paham.
    kandidat.sort((a, b) => b.skor - a.skor);
    const terbaik = kandidat[0];
    return terbaik.skor > 0 ? terbaik : null;
}

/** Versi lama: ambil satu foto dari satu kata kunci (dipakai kalau perlu) */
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
            const jenis = String(h.title || "");
            // Hindari logo & peta -- itu bukan foto berita
            if (bukanFoto(jenis)) continue;
            if (!/\.(jpg|jpeg|png|webp)$/i.test(jenis)) continue;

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

// ── KATA KUNCI FOTO DARI JUDUL ──────────────────────────────────────────
//
// VERSI LAMA mengembalikan SATU kata kunci dari daftar tetap, dan kalau
// tidak ada yang cocok ia jatuh ke "technology computer" -- itulah sumber
// foto ngawur. Sekarang mengembalikan DAFTAR kata kunci, dari yang paling
// spesifik (nama merek yang disebut di judul) sampai yang paling umum,
// supaya pencocokan bisa memilih yang benar-benar nyambung.

/** Merek & produk yang dikenal -- dipakai untuk mencari foto yang tepat */
const MEREK = [
    ["whatsapp", "WhatsApp messaging app"],
    ["instagram", "Instagram app smartphone"],
    ["facebook", "Facebook social media"],
    ["tiktok", "TikTok app smartphone"],
    ["telegram", "Telegram messaging app"],
    ["youtube", "YouTube video platform"],
    ["twitter", "Twitter social media"],
    ["chatgpt", "ChatGPT OpenAI artificial intelligence"],
    ["openai", "OpenAI artificial intelligence"],
    ["gemini", "Google Gemini artificial intelligence"],
    ["claude", "artificial intelligence chatbot"],
    ["google", "Google technology company"],
    ["microsoft", "Microsoft technology company"],
    ["apple", "Apple technology company"],
    ["iphone", "iPhone Apple smartphone"],
    ["android", "Android smartphone operating system"],
    ["samsung", "Samsung smartphone"],
    ["xiaomi", "Xiaomi smartphone"],
    ["huawei", "Huawei smartphone"],
    ["oppo", "Oppo smartphone"],
    ["vivo", "Vivo smartphone"],
    ["telkomsel", "Telkomsel Indonesia telecommunications"],
    ["indosat", "Indosat Indonesia telecommunications"],
    ["xl axiata", "Indonesia telecommunications tower"],
    ["nvidia", "Nvidia graphics card"],
    ["intel", "Intel computer processor"],
    ["amd", "AMD computer processor"],
    ["qualcomm", "Qualcomm mobile processor"],
    ["bytedance", "ByteDance technology company"],
    ["grab", "Grab ride hailing app"],
    ["gojek", "Gojek Indonesia ride hailing"],
    ["tokopedia", "Tokopedia Indonesia e-commerce"],
    ["shopee", "Shopee e-commerce app"],
    ["dana", "DANA Indonesia digital wallet"],
    ["ovo", "OVO Indonesia digital wallet"],
    ["gopay", "GoPay Indonesia digital wallet"],
    ["qris", "QRIS Indonesia QR payment"],
    ["bitcoin", "Bitcoin cryptocurrency"],
    ["ethereum", "Ethereum cryptocurrency"],
    ["blockchain", "blockchain cryptocurrency"],
    // Game & esport
    ["mobile legends", "Mobile Legends Bang Bang esports"],
    ["mlbb", "Mobile Legends Bang Bang esports"],
    ["mpl", "Mobile Legends Professional League esports"],
    ["free fire", "Free Fire game esports"],
    ["pubg", "PUBG game esports"],
    ["valorant", "Valorant game esports"],
    ["dota", "Dota 2 game esports"],
    ["genshin", "Genshin Impact game"],
    ["honkai", "Honkai game"],
    ["minecraft", "Minecraft game"],
    ["roblox", "Roblox game"],
    ["fortnite", "Fortnite game"],
    ["call of duty", "Call of Duty game"],
    ["playstation", "PlayStation console"],
    ["xbox", "Xbox console"],
    ["nintendo", "Nintendo console"],
    ["steam", "Steam gaming platform"],
    ["riot games", "Riot Games esports"],
    ["moonton", "Mobile Legends esports tournament"],
    ["garena", "Garena game esports"],
    ["turnamen", "esports tournament stage"],
    ["esport", "esports tournament stage"]
];

/** Topik teknologi yang bisa dicarikan foto nyata */
const TOPIK = [
    [/\b(ai|kecerdasan artifisial|chatgpt|openai|gemini|chatbot|algoritma)\b/i, ["artificial intelligence", "machine learning computer", "robot technology"]],
    [/\b(siber|hacker|keamanan|malware|virus|phishing|data bocor|kebocoran)\b/i, ["cybersecurity computer", "computer security lock", "hacker computer"]],
    [/\b(5g|jaringan|internet|kuota|wifi|seluler|telekomunikasi)\b/i, ["telecommunications tower", "network server", "fiber optic cable"]],
    [/\b(cloud|server|data center|komputasi)\b/i, ["data center server room", "cloud computing server"]],
    [/\b(kripto|bitcoin|ethereum|blockchain|nft)\b/i, ["cryptocurrency", "bitcoin mining"]],
    [/\b(chip|prosesor|semikonduktor|gpu)\b/i, ["computer processor chip", "semiconductor"]],
    [/\b(startup|pendanaan|investasi|modal ventura)\b/i, ["startup business meeting", "business office technology"]],
    [/\b(e-commerce|marketplace|belanja online|jual beli)\b/i, ["e-commerce online shopping", "online store laptop"]],
    [/\b(m-banking|dompet digital|pembayaran|transaksi|qris|bank)\b/i, ["mobile banking smartphone", "online payment smartphone"]],
    [/\b(mobil listrik|ev|baterai|energi)\b/i, ["electric vehicle charging", "battery technology"]],
    [/\b(medsos|media sosial|sosial media|konten|influencer)\b/i, ["social media smartphone", "person using smartphone"]],
    [/\b(pendidikan|sekolah|belajar|siswa|mahasiswa)\b/i, ["students classroom learning", "online learning laptop"]],
    [/\b(kesehatan|medis|dokter|rumah sakit|pasien)\b/i, ["medical technology hospital", "healthcare technology"]],
    [/\b(satelit|antariksa|nasa|luar angkasa)\b/i, ["satellite space technology", "rocket launch"]],
    [/\b(robot|drone|otomasi|mesin)\b/i, ["robot technology", "drone flying"]],
    [/\b(ponsel|smartphone|hp|telepon)\b/i, ["smartphone mobile phone", "person using smartphone"]],
    [/\b(komputer|laptop|pc|komputasi)\b/i, ["laptop computer", "desktop computer workspace"]],
    [/\b(game|gaming|gamer|konsol|permainan)\b/i, ["video game console", "gaming setup computer"]]
];

/**
 * Susun DAFTAR kata kunci foto untuk sebuah berita.
 * Urutannya dari paling spesifik ke paling umum, supaya pencocokan bisa
 * berhenti begitu dapat foto yang benar-benar nyambung.
 */
function kataKunciFoto(judul, kategori) {
    const t = String(judul || "").toLowerCase();
    const daftar = [];

    // 1. Merek/produk yang disebut di judul -- paling spesifik
    for (const [pola, kata] of MEREK) {
        if (t.includes(pola)) daftar.push(kata);
    }

    // 2. Topik teknologi yang cocok
    for (const [pola, kata2] of TOPIK) {
        if (pola.test(t)) daftar.push(...kata2);
    }

    // 3. Kata kunci dari judul itu sendiri (nama diri yang tidak ada di
    //    daftar di atas). Ini membuat berita tentang topik apa pun tetap
    //    bisa dicarikan foto yang relevan.
    const kataJudul = kataBermakna(judul).filter((k) => k.length > 4).slice(0, 4);
    if (kataJudul.length) daftar.push(kataJudul.join(" "));

    // 4. Cadangan terakhir: kategori. Ini HANYA dipakai kalau tiga langkah
    //    di atas tidak menghasilkan foto yang cocok -- dan kalau tetap
    //    tidak cocok, fotonya dibiarkan kosong (bukan diisi foto acak).
    if (kategori === "Esports" || kategori === "Gaming") {
        daftar.push("esports tournament arena");
    } else {
        daftar.push("technology computer");
    }

    return daftar;
}

module.exports = {
    SUMBER, XINET, ambil, tag, bersihkan, rapikanIsi, jadiParagraf, slugDari,
    ambilDariRss, cariFoto, cariFotoCocok, kataKunciFoto, RELEVAN, db,
    kataBermakna, kataDariNamaBerkas, skorKecocokan, bukanFoto, MEREK, TOPIK
};
