/*
  BUANG SEMUA FOTO YANG TIDAK NYAMBUNG — PENYAPUAN BERSIH
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"

  MASALAH SISTEMIK YANG TERBUKTI:
  Mencocokkan kata judul ke nama berkas foto menghasilkan foto yang cocok
  secara KEBETULAN saja, karena banyak kata Indonesia juga merupakan nama
  tempat, nama orang, atau nama benda lain:

    "Thom Haye"  -> "Nilai University"          ("nilai" = nama kampus)
    "ASEAN Club" -> "Asean Garden Building"     ("asean" = nama gedung)
    "Herdman"    -> "Beri-beri ziekenhuis"      (nama rumah sakit)
    "Covid-19"   -> "Zuerich Airport"           (tidak nyambung)
    "MotoGP"     -> "Kuta Mandalika Beach"      (pantai, bukan sirkuit)
    "Marc Marquez" -> "Post Office, Marquez TX" (nama kota)

  KESIMPULAN: cara itu TIDAK BISA dipercaya untuk berita yang topiknya
  tidak jelas. Karena itu:

    1. Foto yang terbukti melenceng DIBUANG
    2. Yang dipertahankan hanya foto yang namanya memuat KATA KHAS dari
       judul berita (nama perusahaan, merek, judul game) -- bukan kata umum

  Berita tanpa foto tetap berita yang utuh. Foto yang salah membuat
  pembaca kehilangan kepercayaan.
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

// Kata umum yang TIDAK BOLEH jadi dasar pencocokan foto.
// Kata-kata ini sering merupakan bagian nama tempat/orang/benda lain.
const KATA_TERLARANG = new Set([
    "group", "buah", "teknologi", "kerja", "raya", "nilai", "asean", "beri",
    "tengah", "barat", "timur", "indah", "jaya", "maju", "kota", "desa",
    "jalan", "rumah", "pasar", "taman", "hutan", "sungai", "gunung",
    "pantai", "pulau", "kolam", "lapangan", "gedung", "kantor", "sekolah",
    "kampus", "universitas", "museum", "perpustakaan", "stasiun", "bandara",
    "pelabuhan", "terminal", "jembatan", "terowongan", "danau", "laut",
    "musim", "bulan", "tahun", "hari", "pekan", "waktu", "jam", "menit",
    "orang", "anak", "ibu", "bapak", "wanita", "pria", "keluarga",
    "masyarakat", "warga", "publik", "umum", "besar", "kecil", "baru",
    "lama", "baik", "buruk", "tinggi", "rendah", "panjang", "pendek",
    "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan",
    "sembilan", "sepuluh", "pertama", "kedua", "ketiga", "akhir",
    "mulai", "selesai", "usai", "habis", "datang", "pergi", "pulang"
]);

/** Apakah foto ini benar-benar nyambung dengan berita? */
function fotoNyambung(judul, isi, urlFoto) {
    const nama = decodeURIComponent(String(urlFoto).split("?")[0].split("/").pop() || "")
        .toLowerCase().replace(/[-_%]/g, " ");

    // Buang awalan ukuran & akhiran berkas
    const namaBersih = nama.replace(/^\d+px /, "").replace(/\.(jpg|jpeg|png|webp)$/i, "");

    // ── 1. Kata KHAS dari judul (minimal 6 huruf, bukan kata terlarang) ──
    const kataJudul = String(judul).toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((k) => k.length >= 6 && !KATA_TERLARANG.has(k));

    // Harus ada minimal SATU kata khas yang muncul di nama berkas
    const cocok = kataJudul.filter((k) => namaBersih.includes(k));

    if (cocok.length >= 1) return true;

    // ── 2. Nama merek/perusahaan yang dikenal ──
    const MEREK = ["samsung", "apple", "iphone", "xiaomi", "oppo", "vivo", "realme",
        "google", "microsoft", "openai", "chatgpt", "nvidia", "intel", "amd",
        "qualcomm", "asus", "acer", "lenovo", "huawei", "sony", "playstation",
        "xbox", "nintendo", "steam", "ubisoft", "moonton", "telkomsel", "indosat",
        "xinet", "nexshop", "tokopedia", "shopee", "grab", "gojek", "bri", "bca",
        "mandiri", "poco", "redmi", "genshin", "minecraft", "roblox", "fortnite",
        "valorant", "dota", "pubg", "free fire", "pokemon", "motogp", "fifa"];

    const judulIsi = (judul + " " + String(isi).slice(0, 400)).toLowerCase();
    for (const m of MEREK) {
        if (judulIsi.includes(m) && namaBersih.includes(m)) return true;
    }

    return false;
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ SAPU BERSIH FOTO TIDAK NYAMBUNG ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,image_url").order("id");

    let dipertahankan = 0, dibuang = 0;

    for (const b of semua || []) {
        if (!b.image_url) continue;

        // Tangkapan situs resmi selalu dipertahankan (itu yang paling tepat)
        if (String(b.image_url).startsWith("/images/")) { dipertahankan++; continue; }

        const isi = String(b.content || "").replace(/<[^>]+>/g, " ").slice(0, 500);

        if (fotoNyambung(b.title, isi, b.image_url)) {
            dipertahankan++;
            continue;
        }

        // Tidak nyambung -> buang fotonya (isi berita tetap utuh)
        const htmlBaru = String(b.content || "")
            .replace(/<figure class="article-inline-image">[\s\S]*?<\/figure>/g, "")
            .replace(/\n{3,}/g, "\n\n");

        const { error } = await sb.from("news_articles").update({
            content: htmlBaru,
            image_url: null, image_alt: null, image_credit: null, image_source_url: null,
            updated_at: new Date().toISOString()
        }).eq("id", b.id);

        if (!error) {
            dibuang++;
            const namaFoto = decodeURIComponent(String(b.image_url).split("/").pop()).slice(0, 54);
            console.log(`  ○ [${b.id}] ${b.title.slice(0, 44)}`);
            console.log(`      buang: ${namaFoto}`);
        }
    }

    // ── Verifikasi ──
    const { data: akhir } = await sb.from("news_articles").select("id,content,image_url,image_credit");
    const total = (akhir || []).length;
    const berfoto = (akhir || []).filter((b) => b.image_url).length;
    const duaFoto = (akhir || []).filter((b) => (String(b.content || "").match(/article-inline-image/g) || []).length >= 2).length;

    const panjangArr = (akhir || []).map((b) => format.panjangTeks(b.content)).sort((a, b) => a - b);

    const hitungInti = {};
    (akhir || []).forEach((b) => {
        if (b.image_url) {
            const i = String(b.image_url).split("/").pop().slice(0, 40);
            hitungInti[i] = (hitungInti[i] || 0) + 1;
        }
    });

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     dipertahankan : ${dipertahankan}`);
    console.log(`     dibuang       : ${dibuang}`);
    console.log(`\n     total berita  : ${total}`);
    console.log(`     berfoto       : ${berfoto}`);
    console.log(`     dengan 2+ foto: ${duaFoto}`);
    console.log(`     foto kembar   : ${Object.values(hitungInti).filter((n) => n > 1).length}`);
    console.log(`     terpendek     : ${panjangArr[0]}  (harus >= 1500)`);
    console.log(`     tengah        : ${panjangArr[Math.floor(total / 2)]}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
