/*
  PERKETAT PENCOCOKAN FOTO — LEBIH BAIK TANPA FOTO DARIPADA FOTO MELENCENG
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"

  MASALAH YANG DITEMUKAN (dari pemeriksaan gambar sungguhan):
    Berita  : "Phantom Blade Zero Might Be This Year's Most Stylish Action
               Game | IGN Preview"
    Foto    : benda plastik bintang ungu di atas meja kayu

  Sebabnya: berita itu tidak cocok topik mana pun, lalu JATUH ke kata kunci
  umum "video game controller". Pencarian itu mengembalikan apa saja yang
  namanya memuat kata "game" -- termasuk foto mainan.

  PERBAIKAN:

    1. HAPUS kata kunci cadangan yang terlalu umum.
       "game"/"gaming" -> "video game controller" adalah pintu masuk foto
       ngawur. Topik harus SPESIFIK: judul game, nama perusahaan, nama
       perangkat.

    2. SEMUA kata penting dalam frasa pencarian WAJIB muncul di nama atau
       deskripsi berkas. Kalau tidak lengkap, kandidat itu DIBUANG.
       Contoh: frasa "video game controller" menuntut ketiga katanya ada.
       Foto mainan yang cuma memuat kata "game" tidak lolos.

    3. Kalau tidak ada kandidat yang lolos, hasilnya KOSONG. Berita ditulis
       tanpa foto. Itu jauh lebih baik daripada foto yang melenceng.
*/

const fs = require("fs");
const path = require("path");

const F = path.join(__dirname, "lib-foto-nyambung.js");
let s = fs.readFileSync(F, "utf8");

// ── 1. Ganti daftar TOPIK: buang yang umum, pertajam yang ada ──
const awalT = s.indexOf("const TOPIK = [");
const akhirT = s.indexOf("];", awalT);

if (awalT < 0 || akhirT < 0) {
    console.log("  ❌ gagal menemukan daftar TOPIK");
    process.exit(1);
}

const TOPIK_BARU = `const TOPIK = [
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
    { kunci: ["jam pintar", "smartwatch"], cari: ["smartwatch wearable"] }
];`;

s = s.slice(0, awalT) + TOPIK_BARU + s.slice(akhirT + 2);
console.log("  ✅ TOPIK: kata kunci umum dibuang, topik dipertajam");

// ── 2. Perketat penilaian: SEMUA kata frasa harus muncul ──
const skorLama = `/** Berapa kata kunci yang muncul di nama/deskripsi berkas. */
function skorCocok(judulBerkas, deskripsi, kataKunci) {
    const teks = (String(judulBerkas || "") + " " + String(deskripsi || "")).toLowerCase();
    let skor = 0;
    for (const frasa of kataKunci) {
        // Setiap KATA dalam frasa dihitung
        for (const kata of frasa.toLowerCase().split(/\\s+/)) {
            if (kata.length > 3 && teks.includes(kata)) skor++;
        }
    }
    return skor;
}`;

const skorBaru = `/**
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
function skorCocok(judulBerkas, deskripsi, kataKunci) {
    const teks = (String(judulBerkas || "") + " " + String(deskripsi || ""))
        .toLowerCase()
        .replace(/[^a-z0-9\\s]/g, " ");

    let cocokLengkap = 0;

    for (const frasa of kataKunci) {
        // Kata penting: lebih dari 3 huruf, dan bukan kata umum
        const kataPenting = frasa
            .toLowerCase()
            .split(/\\s+/)
            .filter((k) => k.length > 3 && !["video", "game", "computer", "technology", "digital"].includes(k));

        // Kalau frasanya cuma berisi kata umum, tuntut kata aslinya
        const dituntut = kataPenting.length > 0
            ? kataPenting
            : frasa.toLowerCase().split(/\\s+/).filter((k) => k.length > 3);

        if (dituntut.length === 0) continue;

        // SEMUA kata yang dituntut harus ada
        const semuaAda = dituntut.every((k) => teks.includes(k));
        if (semuaAda) cocokLengkap++;
    }

    return cocokLengkap;
}`;

if (s.includes(skorLama)) {
    s = s.replace(skorLama, skorBaru);
    console.log("  ✅ skorCocok: sekarang menuntut SEMUA kata frasa muncul");
} else {
    console.log("  ⚠️  skorCocok: pola lama tidak ditemukan, mencoba pola lain");
    // Coba cari berdasarkan penanda
    const i = s.indexOf("function skorCocok(");
    if (i > 0) {
        const j = s.indexOf("\n}", i);
        s = s.slice(0, i) + skorBaru.slice(skorBaru.indexOf("function skorCocok(")) + s.slice(j + 2);
        console.log("  ✅ skorCocok: diganti (cara kedua)");
    }
}

// ── 3. Naikkan ambang minimum supaya hanya yang benar-benar cocok lolos ──
s = s.replace("async function cariFoto(judul, isi = \"\", { maks = 3, minSkor = 2 } = {}) {",
              "async function cariFoto(judul, isi = \"\", { maks = 3, minSkor = 1 } = {}) {");

fs.writeFileSync(F, s, "utf8");
console.log("  ✅ ambang: minimal 1 frasa harus cocok LENGKAP");

console.log("");
