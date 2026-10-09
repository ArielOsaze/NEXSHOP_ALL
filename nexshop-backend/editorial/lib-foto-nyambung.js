/*
  CARI FOTO YANG BENAR-BENAR NYAMBUNG DENGAN ISI BERITA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"
    "jika pakai foto gunakan credit"
    "boleh ada dua foto atau lebih"

  MASALAH YANG HARUS DIHINDARI (terukur pada percobaan sebelumnya):
    - berita Xinet  -> foto "WAIC 2025 Robots"        (tidak nyambung)
    - berita M-Banking -> foto "Computer sound card"  (tidak nyambung)
    - berita AI     -> foto "LoL Worlds 2020 Stage"   (tidak nyambung)
    - berita startup-> berkas "page1-960px-thumbnail.pdf" (halaman PDF!)
  98% foto tidak nyambung. Akar masalahnya: kata kunci terlalu umum, dan
  hasil PERTAMA langsung dipakai tanpa diperiksa.

  CARA KERJA MODUL INI:

    1. Tentukan topik berita dari judul + isi (bukan dari satu kata saja)
    2. Susun kata kunci pencarian yang SPESIFIK untuk topik itu
    3. Ambil BANYAK kandidat dari Wikimedia Commons
    4. Saring kandidat:
         - buang berkas bukan gambar (.pdf, .svg peta, .djvu, scan dokumen)
         - buang yang lebarnya < 640 px
         - buang yang tidak berlisensi bebas
    5. Periksa kecocokan: kata kunci topik harus muncul di nama berkas
       atau deskripsinya. Kalau tidak ada yang cocok, KEMBALIKAN KOSONG --
       lebih baik berita tanpa foto daripada berita dengan foto melenceng.
    6. Sertakan kredit: nama pemilik hak + jenis lisensi + tautan halaman

  ATURAN PENTING: modul ini TIDAK PERNAH memaksakan foto. Kalau tidak ada
  yang benar-benar nyambung, hasilnya kosong dan berita ditulis tanpa foto.
*/

const https = require("https");

const UA = "NexShopEditorial/1.0 (https://nexshop.cloud; editorial@nexshop.cloud)";

function ambilJson(url, timeoutMs = 18000) {
    return new Promise((resolve) => {
        const req = https.get(url, { headers: { "User-Agent": UA }, timeout: timeoutMs }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume();
                return ambilJson(res.headers.location, timeoutMs).then(resolve);
            }
            let d = "";
            res.on("data", (c) => { d += c; });
            res.on("end", () => {
                try { resolve(JSON.parse(d)); } catch (e) { resolve(null); }
            });
        });
        req.on("error", () => resolve(null));
        req.on("timeout", () => { req.destroy(); resolve(null); });
    });
}

// ── TOPIK: memetakan isi berita ke kata kunci pencarian yang SPESIFIK ───
// Kata kunci harus cukup khusus supaya hasilnya benar-benar berkaitan.
// "technology computer" terlalu umum -- itu penyebab foto melenceng.
const TOPIK = [
    // ── Game & esports: harus menyebut judul game atau timnya ──
    { kunci: ["mobile legends", "mlbb", "mpl id", "mpl indonesia", "moonton", "land of dawn"],
      cari: ["Mobile Legends Bang Bang", "Mobile Legends Professional League"] },
    { kunci: ["evos"], cari: ["EVOS esports"] },
    { kunci: ["onic"], cari: ["ONIC esports"] },
    { kunci: ["rrq"], cari: ["RRQ esports"] },
    { kunci: ["bigetron"], cari: ["Bigetron esports"] },
    { kunci: ["alter ego esports"], cari: ["Alter Ego esports"] },
    { kunci: ["free fire"], cari: ["Free Fire game"] },
    { kunci: ["pubg"], cari: ["PUBG Mobile game"] },
    { kunci: ["valorant"], cari: ["Valorant game"] },
    { kunci: ["dota 2", "dota2"], cari: ["Dota 2 game"] },
    { kunci: ["counter strike", "cs2", "cs:go"], cari: ["Counter Strike game"] },
    { kunci: ["genshin"], cari: ["Genshin Impact game"] },
    { kunci: ["roblox"], cari: ["Roblox game"] },
    { kunci: ["minecraft"], cari: ["Minecraft game"] },
    { kunci: ["fortnite"], cari: ["Fortnite game"] },
    { kunci: ["call of duty"], cari: ["Call of Duty game"] },
    { kunci: ["fifa", "ea sports"], cari: ["FIFA video game"] },
    { kunci: ["league of legends"], cari: ["League of Legends game"] },
    { kunci: ["honkai"], cari: ["Honkai game"] },
    { kunci: ["pubgm"], cari: ["PUBG Mobile game"] },
    { kunci: ["e-football", "efootball"], cari: ["eFootball game"] },

    // ── Konsol & platform ──
    { kunci: ["playstation", "ps5", "ps4"], cari: ["PlayStation 5 console"] },
    { kunci: ["xbox"], cari: ["Xbox console"] },
    { kunci: ["nintendo", "switch 2"], cari: ["Nintendo Switch console"] },
    { kunci: ["steam deck"], cari: ["Steam Deck console"] },
    { kunci: ["steam"], cari: ["Steam platform computer"] },

    // ── Perusahaan teknologi: harus menyebut namanya ──
    { kunci: ["openai", "chatgpt", "gpt-5", "gpt-6", "sora"], cari: ["OpenAI artificial intelligence"] },
    { kunci: ["anthropic", "claude"], cari: ["Anthropic artificial intelligence"] },
    { kunci: ["google", "gemini", "deepmind", "android"], cari: ["Google headquarters building"] },
    { kunci: ["apple", "iphone", "ipad", "macbook", "ios"], cari: ["Apple iPhone smartphone"] },
    { kunci: ["samsung", "galaxy"], cari: ["Samsung Galaxy smartphone"] },
    { kunci: ["xiaomi", "redmi"], cari: ["Xiaomi smartphone"] },
    { kunci: ["huawei"], cari: ["Huawei smartphone"] },
    { kunci: ["oppo"], cari: ["Oppo smartphone"] },
    { kunci: ["vivo"], cari: ["Vivo smartphone"] },
    { kunci: ["realme"], cari: ["Realme smartphone"] },
    { kunci: ["asus", "rog"], cari: ["Asus laptop computer"] },
    { kunci: ["lenovo"], cari: ["Lenovo laptop computer"] },
    { kunci: ["acer"], cari: ["Acer laptop computer"] },
    { kunci: ["nvidia", "geforce", "rtx"], cari: ["Nvidia graphics card"] },
    { kunci: ["intel", "core ultra"], cari: ["Intel processor chip"] },
    { kunci: ["amd", "ryzen", "radeon"], cari: ["AMD processor chip"] },
    { kunci: ["qualcomm", "snapdragon"], cari: ["Qualcomm Snapdragon chip"] },
    { kunci: ["mediatek", "dimensity"], cari: ["MediaTek processor chip"] },
    { kunci: ["microsoft", "surface", "windows"], cari: ["Microsoft Surface laptop"] },
    { kunci: ["meta", "facebook", "instagram", "whatsapp"], cari: ["Meta Facebook headquarters"] },
    { kunci: ["tiktok", "bytedance"], cari: ["TikTok application"] },
    { kunci: ["twitter", " x.com"], cari: ["Twitter social media"] },
    { kunci: ["netflix"], cari: ["Netflix logo"] },
    { kunci: ["spotify"], cari: ["Spotify logo"] },
    { kunci: ["amazon", "aws"], cari: ["Amazon Web Services data center"] },
    { kunci: ["telkomsel", "indosat", "xl axiata", "tri "], cari: ["telecommunications tower Indonesia"] },
    { kunci: ["xinet", "nexshop"], cari: ["digital product company office"] },

    // ── Perangkat & konsep: kata kunci harus spesifik ──
    { kunci: ["data center", "pusat data"], cari: ["data center server room"] },
    { kunci: ["server"], cari: ["server rack computer"] },
    { kunci: ["robot", "robotik", "humanoid"], cari: ["humanoid robot"] },
    { kunci: ["kecerdasan artifisial", "artificial intelligence", "machine learning", "ai generatif"],
      cari: ["artificial intelligence machine learning"] },
    { kunci: ["keamanan siber", "cybersecurity", "hacker", "malware", "ransomware", "phishing", "data bocor"],
      cari: ["cybersecurity computer security"] },
    { kunci: ["kripto", "cryptocurrency", "bitcoin", "ethereum", "blockchain"], cari: ["Bitcoin cryptocurrency"] },
    { kunci: ["cloud computing", "komputasi awan"], cari: ["cloud computing server"] },
    { kunci: ["5g", "jaringan 5g"], cari: ["5G cellular tower"] },
    { kunci: ["internet"], cari: ["internet network cable"] },
    { kunci: ["mobil listrik", "kendaraan listrik", "electric vehicle", " ev "], cari: ["electric car vehicle"] },
    { kunci: ["drone"], cari: ["drone aircraft"] },
    { kunci: ["satelit", "satellite"], cari: ["satellite spacecraft"] },
    { kunci: ["roket", "rocket", "spacex"], cari: ["rocket launch spacecraft"] },
    { kunci: ["startup", "venture capital", "pendanaan startup"], cari: ["startup business technology"] },
    { kunci: ["fintech", "dompet digital", "digital wallet", "pembayaran digital"], cari: ["mobile payment fintech"] },
    { kunci: ["e-commerce", "marketplace", "belanja online"], cari: ["online shopping e-commerce"] },
    { kunci: ["laptop"], cari: ["laptop computer"] },
    { kunci: ["smartphone", "ponsel"], cari: ["smartphone mobile phone"] },
    { kunci: ["headphone", "earbuds", "tws"], cari: ["headphones audio"] },
    { kunci: ["kamera"], cari: ["digital camera"] },
    { kunci: ["printer"], cari: ["printer computer"] },
    { kunci: ["tv ", "televisi", "smart tv"], cari: ["television screen"] },
    { kunci: ["jam pintar", "smartwatch"], cari: ["smartwatch wearable"] },

    // ── Keuangan, pasar modal, dan ekonomi ──
    { kunci: ["ihsg", "indeks harga saham", "bursa efek", "bei ", "idx "],
      cari: ["Indonesia Stock Exchange", "Jakarta Stock Exchange building"] },
    { kunci: ["saham", "emiten", "pasar modal", "reksa dana"],
      cari: ["stock market trading", "stock exchange building"] },
    { kunci: ["rupiah", "nilai tukar", "kurs"], cari: ["Indonesian rupiah banknotes"] },
    { kunci: ["bank indonesia", "bi rate", "suku bunga"], cari: ["Bank Indonesia building"] },
    { kunci: ["ojk", "otoritas jasa keuangan"], cari: ["Otoritas Jasa Keuangan"] },
    { kunci: ["inflasi", "deflasi"], cari: ["inflation economy"] },
    { kunci: ["pajak", "djp"], cari: ["tax office Indonesia"] },
    { kunci: ["anggaran", "apbn", "belanja negara"], cari: ["government budget Indonesia"] },
    { kunci: ["investasi", "investor"], cari: ["investment business meeting"] },
    { kunci: ["umkm", "usaha mikro"], cari: ["small business market Indonesia"] },
    { kunci: ["kredit", "pinjaman", "utang"], cari: ["bank loan finance"] },

    // ── Energi & lingkungan ──
    { kunci: ["listrik", "pln"], cari: ["electricity power lines"] },
    { kunci: ["energi terbarukan", "panel surya", "solar"], cari: ["solar panel renewable energy"] },
    { kunci: ["batu bara"], cari: ["coal mining"] },
    { kunci: ["perubahan iklim", "iklim"], cari: ["climate change environment"] },
    { kunci: ["polusi", "emisi"], cari: ["air pollution factory"] },

    // ── Kesehatan ──
    { kunci: ["kesehatan", "penyakit", "virus", "vaksin"], cari: ["healthcare medical hospital"] },
    { kunci: ["earbuds", "earphone", "headset"], cari: ["headphones earphones"] },

    // ── Pemerintahan & hukum ──
    { kunci: ["kementerian", "menteri"], cari: ["Indonesian government building"] },
    { kunci: ["dpr", "parlemen"], cari: ["Indonesian parliament building"] },
    { kunci: ["polisi", "kepolisian"], cari: ["Indonesian police"] },
    { kunci: ["pengadilan", "hukum"], cari: ["courtroom law justice"] },
    { kunci: ["presiden", "prabowo"], cari: ["Indonesian president palace"] },

    // ── Transportasi ──
    { kunci: ["kereta", "kai", "mrt", "lrt"], cari: ["train railway Indonesia"] },
    { kunci: ["pesawat", "penerbangan", "bandara"], cari: ["airport airplane"] },
    { kunci: ["jalan tol"], cari: ["highway toll road Indonesia"] },
    { kunci: ["pelabuhan", "kapal"], cari: ["port ship Indonesia"] },

    // ── Pertanian & pangan ──
    { kunci: ["pertanian", "padi", "beras"], cari: ["rice field Indonesia"] },
    { kunci: ["nelayan", "perikanan"], cari: ["fisherman boat Indonesia"] },

    // ── Bencana & cuaca ──
    { kunci: ["gempa", "tsunami"], cari: ["earthquake seismic"] },
    { kunci: ["banjir"], cari: ["flood Indonesia"] },
    { kunci: ["erupsi", "gunung meletus", "vulkanik"], cari: ["volcano eruption Indonesia"] },
    { kunci: ["cuaca", "bmkg"], cari: ["weather rain clouds"] }
];

/** Tentukan daftar kata kunci pencarian dari judul + isi berita. */
// ── KATA UMUM yang tidak layak jadi kata kunci pencarian ──
const KATA_UMUM = new Set([
    "yang", "dan", "atau", "untuk", "dari", "dengan", "pada", "dalam", "ini",
    "itu", "tersebut", "adalah", "akan", "telah", "sudah", "juga", "serta",
    "kata", "ujar", "menurut", "sebut", "dapat", "harus", "belum", "bisa",
    "sementara", "namun", "tetapi", "karena", "sehingga", "jika", "bila",
    "setelah", "sebelum", "agar", "para", "oleh", "secara", "saat", "ketika",
    "banyak", "beberapa", "sejumlah", "hal", "cara", "salah", "satu", "tidak",
    "hanya", "saja", "pun", "lah", "nya", "ini", "jadi", "bakal", "mau",
    "kenapa", "bagaimana", "apa", "siapa", "kapan", "di", "ke", "pada",
    "resmi", "baru", "terbaru", "terkini", "hari", "tahun", "bulan", "pekan",
    "naik", "turun", "besar", "kecil", "tinggi", "rendah", "jadi", "usai",
    "soal", "usut", "berita", "kabar", "info", "update", "daftar", "ini",
    "harga", "cara", "alasan", "penyebab", "dampak", "simak", "intip",
    "begini", "ternyata", "kok", "sih", "deh", "yah", "dong", "nih",
    "wajib", "gratis", "murah", "mahal", "bagus", "jelek", "canggih"
]);

/**
 * Susun kata kunci pencarian foto dari JUDUL BERITA itu sendiri.
 *
 * Yang dicari lebih dulu: NAMA DIRI (kata berhuruf besar di tengah judul),
 * karena itu petunjuk paling kuat -- nama perusahaan, merek, atau orang.
 * Sesudah itu kata panjang yang khas.
 *
 * @returns {Array<string>} 0-4 kata kunci pencarian
 */
function kataKunciDariJudul(judul) {
    const asli = String(judul || "");
    const hasil = [];

    // ── 1. NAMA DIRI: kata berhuruf besar bukan di awal kalimat ──
    const kataJudul = asli.split(/\s+/);
    const namaDiri = [];

    for (let i = 1; i < kataJudul.length; i++) {
        const k = kataJudul[i].replace(/[^a-zA-Z0-9]/g, "");
        if (k.length < 3) continue;
        // Huruf besar di tengah kalimat = kemungkinan nama diri
        if (k[0] === k[0].toUpperCase() && k[0] !== k[0].toLowerCase()) {
            if (!KATA_UMUM.has(k.toLowerCase())) namaDiri.push(k);
        }
    }

    // Gabungkan nama diri yang berdampingan jadi satu frasa
    if (namaDiri.length >= 2) hasil.push(namaDiri.slice(0, 2).join(" "));
    if (namaDiri.length >= 1) hasil.push(namaDiri[0]);

    // ── 2. KATA PANJANG yang khas ──
    const kataPanjang = asli
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((k) => k.length >= 6 && !KATA_UMUM.has(k));

    // Ambil 2 kata terpanjang -- biasanya kata paling khas
    const terpanjang = [...new Set(kataPanjang)].sort((a, b) => b.length - a.length).slice(0, 2);
    hasil.push(...terpanjang);

    return [...new Set(hasil.filter(Boolean))].slice(0, 4);
}

function kataKunciUntuk(judul, isi) {
    const teks = (judul + " " + isi).toLowerCase();
    const hasil = [];

    // Cocokkan sebagai KATA UTUH, bukan potongan kata.
    // Tanpa ini, kata kunci pendek seperti "ai" akan cocok ke dalam
    // kata lain seperti "naik", "kenali", atau "pantai" -- dan berita
    // transportasi mendapat foto kecerdasan artifisial.
    const cocok = (k) => {
        const pola = new RegExp(`(^|[^a-z0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`, "i");
        return pola.test(teks);
    };

    for (const t of TOPIK) {
        if (t.kunci.some(cocok)) {
            hasil.push(...t.cari);
        }
        if (hasil.length >= 4) break;   // 4 kandidat cukup
    }
    return [...new Set(hasil)];
}

/** Buang berkas yang bukan foto layak pakai. */
function layakDipakai(judulBerkas, info, lebar) {
    const n = String(judulBerkas || "").toLowerCase();

    // Bukan gambar
    if (/\.(pdf|djvu|svg|tif|tiff|gif|ogv|webm|mp4|ogg|flac|wav)$/i.test(n)) return false;
    if (n.includes("page1-") || n.includes("thumbnail.pdf")) return false;
    if (/scan|document|manuscript|book|letter|poster|map|chart|diagram|graph/i.test(n)) return false;

    // Terlalu kecil
    if (lebar && lebar < 640) return false;

    // Harus gambar
    if (!/\.(jpg|jpeg|png|webp)$/i.test(n)) return false;

    // ── BUKAN FOTO ASLI ──
    // Pemilik toko: "smua foto gabole generate harus asli"
    // Gambar hasil AI, render 3D, atau ilustrasi komputer tidak boleh
    // dipakai -- yang dipakai harus foto sungguhan (kamera).
    const teks = n + " " + String((info && info.extmetadata && info.extmetadata.ImageDescription
        && info.extmetadata.ImageDescription.value) || "").toLowerCase();

    const penandaAI = [
        "dall-e", "dalle", "midjourney", "stable diffusion", "generated image",
        "ai generated", "ai-generated", "artificial intelligence generated",
        "text-to-image", "render", "3d render", "cgi", "computer generated",
        "digital art", "digital illustration", "concept art", "fan art",
        "vector", "drawing", "painting", "illustration", "clipart", "logo",
        "screenshot of a game", "game screenshot", "mockup"
    ];
    if (penandaAI.some((p) => teks.includes(p))) return false;

    return true;
}

/**
 * Nilai kecocokan kandidat foto.
 *
 * ATURAN KETAT: satu frasa pencarian dianggap COCOK hanya kalau SEMUA
 * kata pentingnya muncul di nama atau deskripsi berkas.
 *
 * Contoh: frasa "video game controller" menuntut kata "video", "game",
 * dan "controller" ketiganya ada. Foto mainan yang namanya cuma memuat
 * "game" TIDAK lolos -- dan memang itu penyebab foto melenceng sebelumnya.
 *
 * @returns {number} jumlah frasa yang cocok LENGKAP
 */
/**
 * Nilai kecocokan kandidat foto.
 *
 * ATURAN KETAT:
 *   1. Satu frasa dianggap COCOK hanya kalau SEMUA kata pentingnya muncul
 *      di NAMA BERKAS. Deskripsi hanya menambah nilai, tidak menentukan
 *      kelolosan -- tanpa aturan ini, deskripsi panjang membuat kata kunci
 *      apa pun "cocok" dan berita saham bisa dapat foto gunung.
 *   2. Frasa dianggap SANGAT cocok (nilai 2) kalau kata pentingnya muncul
 *      di nama berkas DAN di deskripsi.
 *
 * @returns {number} nilai kecocokan
 */
function skorCocok(judulBerkas, deskripsi, kataKunci) {
    const nama = String(judulBerkas || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ");
    const desk = String(deskripsi || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ");

    let nilai = 0;

    for (const frasa of kataKunci) {
        const kataPenting = frasa
            .toLowerCase()
            .split(/\s+/)
            .filter((k) => k.length > 3 && !["video", "game", "computer", "technology", "digital"].includes(k));

        const dituntut = kataPenting.length > 0
            ? kataPenting
            : frasa.toLowerCase().split(/\s+/).filter((k) => k.length > 3);

        if (dituntut.length === 0) continue;

        // WAJIB: semua kata penting ada di NAMA BERKAS
        const adaDiNama = dituntut.every((k) => nama.includes(k));
        if (!adaDiNama) continue;

        // Nilai tambah kalau juga disebut di deskripsi
        const adaDiDesk = dituntut.every((k) => desk.includes(k));
        nilai += adaDiDesk ? 2 : 1;
    }

    return nilai;
}

/**
 * Cari foto untuk sebuah berita.
 * @returns {Array} 0-3 foto: { url, halaman, kredit, lisensi, judul, lebar }
 */
async function cariFoto(judul, isi = "", { maks = 3, minSkor = 2 } = {}) {
    // Jalur 1: kata kunci dari daftar topik
    const dariTopik = kataKunciUntuk(judul, isi);

    // Jalur 2: kata kunci dari judul berita itu sendiri (nama diri & kata khas).
    // Judul memuat nama perusahaan, merek, atau orang -- itu pencarian paling
    // tepat, dan itulah yang membuat berita "IHSG", "Kaspersky", atau
    // "earbuds" tetap mendapat foto yang nyambung.
    const dariJudul = kataKunciDariJudul(judul);

    const kataKunci = [...new Set([...dariTopik, ...dariJudul])].slice(0, 6);
    if (kataKunci.length === 0) return [];

    const kandidat = [];

    for (const kk of kataKunci.slice(0, 4)) {
        const url = "https://commons.wikimedia.org/w/api.php?" + new URLSearchParams({
            action: "query", format: "json", generator: "search",
            gsrsearch: `filetype:bitmap ${kk}`, gsrnamespace: "6", gsrlimit: "20",
            prop: "imageinfo", iiprop: "url|size|extmetadata", iiurlwidth: "1280"
        }).toString();

        const data = await ambilJson(url);
        const halaman = (data && data.query && data.query.pages) || {};

        for (const p of Object.values(halaman)) {
            const info = p.imageinfo && p.imageinfo[0];
            if (!info) continue;

            if (!layakDipakai(p.title, info, info.width)) continue;

            const em = info.extmetadata || {};
            const lisensi = (em.LicenseShortName && em.LicenseShortName.value) || "";
            const pemilik = (em.Artist && em.Artist.value || "").replace(/<[^>]+>/g, "").trim();

            // Hanya lisensi bebas
            if (!/cc|public domain|cc0|attribution/i.test(lisensi)) continue;
            if (!pemilik) continue;

            const skor = skorCocok(p.title, em.ImageDescription && em.ImageDescription.value, kataKunci);
            if (skor < minSkor) continue;

            // URL Wikimedia kadang memuat parameter pelacak yang MERUSAK
            // gambar (?utm_source=commons.wikimedia.org&...). Parameter itu
            // dibuang di sini supaya URL yang tersimpan pasti bisa dimuat.
            const urlBersih = String(info.thumburl || info.url || "").split("?")[0];

            kandidat.push({
                url: urlBersih,
                halaman: info.descriptionurl || "",
                kredit: pemilik.slice(0, 90),
                lisensi: lisensi.slice(0, 40),
                judul: p.title.replace(/^File:/, ""),
                lebar: info.width,
                skor
            });
        }

        await new Promise((r) => setTimeout(r, 700));   // jangan dibanjiri
    }

    // Buang kembar, urutkan dari yang paling cocok
    const unik = new Map();
    kandidat.forEach((k) => { if (!unik.has(k.url)) unik.set(k.url, k); });

    const urut = [...unik.values()].sort((a, b) => b.skor - a.skor);

    // Foto dalam SATU berita harus benar-benar berbeda, bukan sekadar
    // berkas berbeda dari deretan yang sama.
    // Contoh masalah: tiga foto "Artificial Intelligence & AI & Machine
    // Learning.jpg", "...-30.jpg", "...-31.jpg" -- secara teknis berbeda
    // berkas, tapi bagi pembaca itu gambar yang sama diulang tiga kali.
    // Karena itu yang dibandingkan adalah INTI nama berkasnya.
    const inti = (nama) => String(nama || "")
        .replace(/^File:/i, "")
        .replace(/\.(jpg|jpeg|png|webp)$/i, "")
        .replace(/[-_ ]*\d+$/, "")          // buang nomor urut di ujung
        .replace(/[-_ ]+/g, " ")
        .toLowerCase()
        .trim()
        .slice(0, 45);

    const dipakai = new Set();
    const hasil = [];

    for (const k of urut) {
        const i = inti(k.judul);
        if (dipakai.has(i)) continue;
        dipakai.add(i);
        hasil.push(k);
        if (hasil.length >= maks) break;
    }

    return hasil;
}

module.exports = { cariFoto, kataKunciUntuk, kataKunciDariJudul, layakDipakai, TOPIK };
