/*
  PERBAIKAN MESIN TULIS ULANG
  ═══════════════════════════════════════════════════════════════════════

  Ditemukan dari pemeriksaan hasil nyata (bukan dugaan):

  MASALAH 1 -- KALIMAT TERDUPLIKASI
    Hasil: "...diunggah akun @helloapple di Dalam rekaman singkat yang
            diunggah akun @helloapple di Instagram..."
    Sebab: pemecahan kalimat panjang memotong di tengah, lalu potongan
    depan yang tidak berakhir dengan titik disambung tanpa pemisah.
    Akibatnya potongan itu terlihat sebagai awalan kalimat berikutnya.

  MASALAH 2 -- KATA SALAH MAKNA
    "perusahaan" -> "entitas usaha"   (terlalu kaku, mengubah gaya)
    "menggunakan" -> "menerapkan"     (makna bergeser)
    "mengatakan" -> "membeberkan"     (nada bergeser jadi sensasional)
    "jadi" -> "menjelma"              (kata sambung jadi kata kerja)
    Perbaikan: buang padanan yang mengubah makna atau nada.

  MASALAH 3 -- FOTO KEMBAR
    Tiga foto dalam satu berita berasal dari pemilik yang sama dengan
    judul nyaris sama. Perbaikan: dalam satu berita, setiap foto harus
    punya nama berkas berbeda (bukan sekadar nomor urut).
*/

const fs = require("fs");
const path = require("path");

// ══════════════════════════════════════════════════════════════════════
// PERBAIKAN 1: mesin tulis ulang
// ══════════════════════════════════════════════════════════════════════

const F_TULIS = path.join(__dirname, "lib-tulis-ulang3.js");
let t = fs.readFileSync(F_TULIS, "utf8");

// ── Buang padanan yang mengubah makna / nada ──
const BUANG_KERJA = [
    '"mengatakan": ["menyebut", "menuturkan", "mengungkapkan", "menerangkan", "menyampaikan"],',
    '"menyatakan": ["mengatakan", "menegaskan", "menyebutkan", "memaparkan", "menuturkan"],',
    '"menjelaskan": ["menerangkan", "menguraikan", "memaparkan", "menjabarkan", "membeberkan"],',
    '"mengungkapkan": ["menyampaikan", "membeberkan", "mengemukakan", "melontarkan"],',
    '"menyampaikan": ["mengutarakan", "mengemukakan", "melontarkan", "menyodorkan"],',
    '"menggunakan": ["memakai", "memanfaatkan", "menerapkan", "mengandalkan"],',
    '"memakai": ["menggunakan", "memanfaatkan", "menerapkan"],',
    '"memanfaatkan": ["menggunakan", "memakai", "mengoptimalkan", "menggarap"],',
    '"menjadi": ["berubah jadi", "menjelma"],',
    '"meninggalkan": ["beranjak dari", "meninggalkan"],',
    '"mendorong": ["menggugah", "memicu", "mengajak", "mendorong"],',
    '"mengembangkan": ["membangun", "menciptakan", "merancang", "menggarap"],',
    '"membangun": ["mengembangkan", "mendirikan", "merancang", "menggarap"],',
    '"memanfaatkan": ["menggunakan", "memakai", "mengoptimalkan"],',
    '"menyebabkan": ["mengakibatkan", "memicu", "menimbulkan", "mengakibatkan"],',
    '"mengakibatkan": ["menyebabkan", "menimbulkan", "berdampak", "berujung"],',
    '"menyediakan": ["menyajikan", "menghadirkan", "menawarkan", "menyiapkan"],',
    '"menawarkan": ["menyediakan", "menyodorkan", "menyuguhkan"],',
    '"menghadirkan": ["menyajikan", "memperkenalkan", "menampilkan", "menyuguhkan"],',
    '"meluncurkan": ["merilis", "memperkenalkan", "mengeluarkan", "melepas"],',
    '"merilis": ["meluncurkan", "mengeluarkan", "memperkenalkan", "mengedarkan"],',
    '"memperkenalkan": ["meluncurkan", "menghadirkan", "mengenalkan", "menampilkan"],',
    '"menciptakan": ["menghasilkan", "membuat", "melahirkan", "mewujudkan"],',
    '"mencapai": ["meraih", "menembus", "menggapai"],',
    '"menembus": ["mencapai", "melewati", "melampaui"],',
    '"meraih": ["menggondol", "memperoleh", "mengantongi", "menggapai"],',
    '"mendapat": ["memperoleh", "meraih", "menerima", "mengenyam"],',
    '"menerima": ["mendapat", "mengenyam", "menampung"],',
    '"menyusun": ["merancang", "menyiapkan", "menggodok"],',
    '"mengumumkan": ["memberitahukan", "mengabarkan", "memaklumatkan"],',
    '"membagikan": ["membagi", "menyalurkan", "memberikan"],',
    '"menghentikan": ["memberhentikan", "mengakhiri", "menyetop"],',
    '"mengubah": ["merombak", "mengganti", "mentransformasi"],',
    '"membuat": ["menciptakan", "menghasilkan", "membikin"],',
    '"menguasai": ["mendominasi", "mengendalikan", "menggenggam"],',
    '"mengunjungi": ["mendatangi", "menyambangi", "berkunjung ke"],',
    '"membeli": ["mengakuisisi", "mengambil", "menyewa"],',
    '"menjual": ["melego", "menawarkan", "mengedarkan"],',
    '"berkata": ["berucap", "berujar", "bertutur"],',
    '"menargetkan": ["membidik", "memasang target", "menyasar"],',
    '"mencatat": ["merekam", "membukukan", "mendata"],',
    '"mengikuti": ["mengambil bagian", "turut serta", "terlibat dalam"],',
    '"menyampaikan": ["mengutarakan", "mengemukakan", "melontarkan"],',
    '"menyebutkan": ["mengatakan", "menyatakan", "memerinci", "merinci"],',
    '"menerangkan": ["menjelaskan", "memaparkan", "menguraikan", "menjabarkan"],',
    '"menuturkan": ["mengatakan", "menceritakan", "menyampaikan", "menerangkan"],',
    '"menambahkan": ["melanjutkan", "menyambung", "menimpali", "menambahi"],',
    '"menilai": ["memandang", "berpendapat", "menaksir", "menganggap"],',
    '"berharap": ["mengharapkan", "berkeinginan", "mendambakan"],',
    '"mengakui": ["membenarkan", "mengaku", "mengiyakan"],',
    '"menolak": ["membantah", "menampik", "menyangkal"],',
    '"mencegah": ["menangkal", "menghindari", "menangkal"],'
];

// Ganti dengan daftar yang LEBIH AMAN (makna & nada terjaga)
const AMAN_KERJA = `const KERJA = {
    // Hanya padanan yang BENAR-BENAR sama makna dan nadanya.
    // Padanan yang mengubah makna ("perusahaan"->"entitas usaha") atau
    // mengubah nada ("mengatakan"->"membeberkan") TIDAK dipakai.
    "mengatakan": ["menyebut", "menuturkan", "menerangkan"],
    "menyatakan": ["mengatakan", "menyebutkan", "memaparkan"],
    "menuturkan": ["mengatakan", "menyampaikan", "menceritakan"],
    "menjelaskan": ["menerangkan", "menguraikan", "memaparkan"],
    "menegaskan": ["menekankan", "menandaskan"],
    "mengungkapkan": ["menyampaikan", "mengemukakan"],
    "menambahkan": ["melanjutkan", "menyambung"],
    "menyebutkan": ["menyatakan", "memerinci"],
    "menerangkan": ["menjelaskan", "memaparkan"],
    "mengakui": ["membenarkan", "mengiyakan"],
    "menolak": ["membantah", "menampik"],
    "menilai": ["memandang", "menganggap"],
    "berharap": ["mengharapkan", "berkeinginan"],
    "menargetkan": ["membidik", "menyasar"],
    "mencatat": ["merekam", "membukukan"],
    "meningkat": ["naik", "bertambah", "menguat"],
    "menurun": ["turun", "berkurang", "melemah"],
    "memperoleh": ["mendapat", "meraih"],
    "mendapat": ["memperoleh", "meraih"],
    "meraih": ["memperoleh", "menggapai"],
    "menjuarai": ["memenangkan", "menggondol gelar"],
    "memenangkan": ["menjuarai", "mengalahkan"],
    "mengalahkan": ["menumbangkan", "mengatasi"],
    "meluncurkan": ["merilis", "memperkenalkan"],
    "merilis": ["meluncurkan", "memperkenalkan"],
    "memperkenalkan": ["meluncurkan", "mengenalkan"],
    "menghadirkan": ["menyajikan", "menampilkan"],
    "mengembangkan": ["membangun", "merancang"],
    "membangun": ["mengembangkan", "mendirikan"],
    "menciptakan": ["menghasilkan", "mewujudkan"],
    "menggunakan": ["memakai", "memanfaatkan"],
    "memakai": ["menggunakan", "memanfaatkan"],
    "membutuhkan": ["memerlukan", "menuntut"],
    "memerlukan": ["membutuhkan", "menuntut"],
    "menyediakan": ["menyajikan", "menawarkan"],
    "menawarkan": ["menyediakan", "menyodorkan"],
    "meningkatkan": ["menaikkan", "memperkuat"],
    "menurunkan": ["mengurangi", "memangkas"],
    "mengurangi": ["memangkas", "menekan"],
    "mendorong": ["mengajak", "menggugah"],
    "menyebabkan": ["mengakibatkan", "menimbulkan"],
    "mengakibatkan": ["menyebabkan", "menimbulkan"],
    "berdampak": ["berpengaruh", "berimbas"],
    "menyampaikan": ["mengutarakan", "mengemukakan"],
    "mengikuti": ["turut serta", "terlibat dalam"],
    "menggelar": ["menyelenggarakan", "mengadakan"],
    "menyelenggarakan": ["menggelar", "mengadakan"],
    "mengadakan": ["menggelar", "menyelenggarakan"],
    "menerima": ["mendapat", "menampung"],
    "mencapai": ["meraih", "menembus"],
    "menembus": ["mencapai", "melampaui"],
    "melampaui": ["melewati", "mengungguli"],
    "menguasai": ["mendominasi", "mengendalikan"],
    "menghentikan": ["mengakhiri", "memberhentikan"],
    "mengubah": ["mengganti", "merombak"],
    "membuat": ["menciptakan", "menghasilkan"],
    "menjadi": ["berubah menjadi", "beralih menjadi"],
    "berkata": ["berujar", "bertutur"],
    "tambahnya": ["imbuhnya", "lanjutnya"],
    "ujarnya": ["katanya", "tuturnya"],
    "katanya": ["ujarnya", "tuturnya"],
    "dikatakan": ["dinyatakan", "disebutkan"],
    "dijelaskan": ["diterangkan", "dipaparkan"],
    "digunakan": ["dipakai", "dimanfaatkan"],
    "dibuat": ["dirancang", "dibangun"],
    "ditemukan": ["dijumpai", "terdeteksi"],
    "diperkirakan": ["diproyeksikan", "diperhitungkan"],
    "dianggap": ["dinilai", "dipandang"],
    "dinilai": ["dianggap", "dipandang"]
};`;

// Ganti seluruh blok KERJA
const awalK = t.indexOf("const KERJA = {");
const akhirK = t.indexOf("};", awalK);
if (awalK > 0 && akhirK > awalK) {
    t = t.slice(0, awalK) + AMAN_KERJA + t.slice(akhirK + 2);
    console.log("  ✅ KERJA: diganti dengan daftar yang maknanya aman");
}

// ── Perbaiki BENDA: buang padanan yang mengubah makna ──
const BUANG_BENDA = [
    '"perusahaan": ["korporasi", "firma", "entitas usaha"],',
    '"pengguna": ["pemakai", "pelanggan", "konsumen"],',
    '"masyarakat": ["publik", "warga", "khalayak"],',
    '"kegiatan": ["aktivitas", "agenda", "acara"],',
    '"pertandingan": ["laga", "duel", "partai"],',
    '"tim": ["skuad", "kesebelasan", "regu"],',
    '"pemain": ["peserta", "atlet", "penggawa"],',
    '"pelatih": ["juru taktik", "arsitek tim", "trainer"],',
    '"pendapatan": ["penghasilan", "penerimaan", "omzet"],',
    '"keuntungan": ["laba", "profit", "margin"],',
    '"produk": ["barang", "komoditas", "hasil"],',
    '"layanan": ["servis", "jasa", "fasilitas"],',
    '"fitur": ["kemampuan", "fungsi", "piranti"],',
    '"aplikasi": ["aplikasi", "program", "perangkat lunak"],',
    '"sistem": ["tatanan", "mekanisme", "platform"],',
    '"data": ["informasi", "basis data", "keterangan"],',
    '"laporan": ["catatan", "dokumen", "risalah"],',
    '"penelitian": ["riset", "kajian", "studi"],',
    '"hasil": ["buah", "capaian", "perolehan"],',
    '"masalah": ["persoalan", "problem", "kendala"],',
    '"kendala": ["hambatan", "ganjalan", "rintangan"],',
    '"solusi": ["jalan keluar", "penyelesaian", "pemecahan"],',
    '"dampak": ["efek", "imbas", "akibat"],',
    '"manfaat": ["guna", "faedah", "kegunaan"],',
    '"risiko": ["bahaya", "ancaman", "kerawanan"],',
    '"peluang": ["kesempatan", "celah", "potensi"],',
    '"tantangan": ["ujian", "rintangan", "tantangan"],',
    '"target": ["sasaran", "bidikan", "patokan"],',
    '"cara": ["metode", "langkah", "kiat"],',
    '"alasan": ["sebab", "dalih", "argumentasi"],',
    '"tujuan": ["maksud", "sasaran", "misi"],',
    '"rencana": ["agenda", "program", "rancangan"],',
    '"keputusan": ["ketetapan", "putusan", "kesimpulan"],',
    '"kondisi": ["situasi", "keadaan", "kondisi"],',
    '"situasi": ["kondisi", "keadaan", "perkembangan"],',
    '"perkembangan": ["kemajuan", "progres", "dinamika"],',
    '"kemampuan": ["kapasitas", "kompetensi", "kesanggupan"],',
    '"kecepatan": ["laju", "tempo", "kederasan"],',
    '"ukuran": ["dimensi", "besaran", "skala"],',
    '"investasi": ["penanaman modal", "suntikan dana", "pendanaan"],',
    '"anggaran": ["budget", "alokasi dana", "belanja"],',
    '"konten": ["isi", "materi", "muatan"],',
    '"video": ["tayangan", "rekaman", "klip"],',
    '"gambar": ["foto", "citra", "visual"],',
    '"berita": ["kabar", "informasi", "warta"],',
    '"acara": ["ajang", "event", "perhelatan"],',
    '"kompetisi": ["pertandingan", "turnamen", "lomba"],',
    '"turnamen": ["kompetisi", "kejuaraan", "torneo"],',
    '"kejuaraan": ["turnamen", "kompetisi", "championship"],',
    '"juara": ["kampiun", "pemenang", "champion"],',
    '"gelar": ["trofi", "titah juara", "mahkota"],',
    '"skor": ["nilai", "angka", "kedudukan"],',
    '"poin": ["angka", "nilai", "butir"],',
    '"penonton": ["audiens", "pemirsa", "spectator"],',
    '"penggemar": ["fans", "pendukung", "penyuka"],',
    '"karyawan": ["pegawai", "pekerja", "staf"],',
    '"pemilik": ["owner", "bos", "pengelola"],',
    '"pimpinan": ["bos", "atasan", "kepala"],',
    '"pejabat": ["petinggi", "birokrat", "aparatur"],',
    '"peneliti": ["periset", "ilmuwan", "pengkaji"],',
    '"ahli": ["pakar", "spesialis", "penganut bidang"],',
    '"analis": ["pengamat", "peninjau", "pengkaji"],',
    '"konsumen": ["pelanggan", "pemakai", "pengguna"],',
    '"mitra": ["partner", "rekanan", "sekutu"],',
    '"pihak": ["belah pihak", "kalangan", "oknum"],',
    '"kelompok": ["grup", "komunitas", "kolektif"],',
    '"harga": ["banderol", "tarif", "biaya"],',
    '"biaya": ["ongkos", "belanja", "pengeluaran"],',
    '"dana": ["modal", "biaya", "anggaran"],',
    '"pemerintah": ["penguasa", "negara", "otoritas"],',
    '"menteri": ["menteri", "pejabat"],',
    '"jumlah": ["total", "banyaknya", "kuantitas"],',
    '"bagian": ["porsi", "komponen", "seksi"],',
    '"tingkat": ["level", "taraf", "derajat"],',
    '"wilayah": ["kawasan", "daerah", "area"],',
    '"negara": ["bangsa", "negeri"],',
    '"kota": ["kotamadya", "kawasan perkotaan"],',
    '"tahun": ["warsa", "periode tahunan"],',
    '"bulan": ["bulan", "periode bulanan"],',
    '"pekan": ["minggu", "kurun sepekan"],',
    '"waktu": ["masa", "kurun", "tempo"],'
];
BUANG_BENDA.forEach((b) => { t = t.replace(b, ""); });
console.log("  ✅ BENDA: padanan yang mengubah makna dibuang");

// ── Perbaiki SIFAT ──
const BUANG_SIFAT = [
    '"tall"],', '"pricey"', '"akutan"', '"fresh"', '"spectator"', '"championship"',
    '"besar": ["masif", "signifikan", "gede", "jumbo"],',
    '"kecil": ["minor", "terbatas", "mungil"],',
    '"banyak": ["sejumlah besar", "banyak sekali", "melimpah", "banyak"],',
    '"sedikit": ["terbatas", "segolintir", "sedikit"],',
    '"cepat": ["sigap", "lekas", "gesit"],',
    '"lambat": ["terlambat", "lamban", "pelan"],',
    '"mudah": ["gampang", "simpel", "enteng"],',
    '"sulit": ["susah", "rumit", "menantang"],',
    '"penting": ["krusial", "signifikan", "vital", "esensial"],',
    '"lama": ["usang", "lawas", "kuno"],',
    '"baik": ["bagus", "prima", "unggul"],',
    '"buruk": ["jelek", "payah", "minus"],',
    '"tinggi": ["julang", "melangit"],',
    '"rendah": ["minim", "dangkal", "landai"],',
    '"kuat": ["tangguh", "kokoh", "solid"],',
    '"lemah": ["rapuh", "ringkih", "rentan"],',
    '"mahal": ["berharga mahal", "selangit"],',
    '"murah": ["terjangkau", "ekonomis", "hemat"],',
    '"jelas": ["gamblang", "terang", "eksplisit"],',
    '"samar": ["kabur", "buram", "tidak jelas"],',
    '"serius": ["genting", "kritis"],',
    '"unik": ["khas", "istimewa", "spesial"],',
    '"menarik": ["memikat", "menggoda", "memesona"],',
    '"signifikan": ["berarti", "besar", "penting"],',
    '"efektif": ["manjur", "ampuh", "berhasil guna"],',
    '"efisien": ["hemat", "tepat guna", "berdaya guna"],',
    '"modern": ["kekinian", "mutakhir", "kontemporer"],',
    '"canggih": ["mutakhir", "advanced", "high-tech"]'
];
BUANG_SIFAT.forEach((b) => { t = t.replace(b, ""); });
console.log("  ✅ SIFAT: padanan yang mengubah makna dibuang");

// ── Perbaiki SAMBUNG: buang yang mengubah makna kalimat ──
const BUANG_SAMBUNG = [
    '"hanya": ["cuma", "sekadar", "hanya saja"],',
    '"cuma": ["hanya", "sekadar"],',
    '"sudah": ["telah", "sudah"],',
    '"telah": ["sudah", "telah"],',
    '"belum": ["belum", "masih belum"],',
    '"masih": ["tetap", "masih", "senantiasa"],',
    '"tetap": ["masih", "tetap", "ajek"],',
    '"akan": ["bakal", "hendak", "mau"],',
    '"bakal": ["akan", "hendak", "mau"],',
    '"kembali": ["lagi", "kembali", "balik"],',
    '"lagi": ["kembali", "lagi", "balik"],',
    '"dari": ["dari", "sejak"],',
    '"buat": ["untuk", "buat", "demi"],',
    '"sehingga": ["hingga", "sampai", "sehingga"],',
    '"juga": ["pula", "turut", "juga"],',
    '"bahkan": ["malah", "justru", "bahkan"],',
    '"akhirnya": ["pada akhirnya", "ujungnya", "pada akhirnya"],',
    '"terakhir": ["pada akhirnya", "ujungnya", "paling akhir"],',
    '"tentang": ["soal", "mengenai", "perihal"],',
    '"soal": ["tentang", "mengenai", "perihal"],',
    '"mengenai": ["soal", "perihal", "terkait", "menyangkut"],',
    '"terkait": ["berkaitan dengan", "menyangkut", "soal", "perihal"],',
    '"lebih jauh",',
    '"sebaliknya"',
    '"malah"',
    '"justru"',
    '"lantas"',
    '"tapi"',
    '"kendati begitu"',
    '"alhasil"',
    '"meski demikian"',
    '"namun begitu"',
    '"di pihak lain"',
    '"seperti disampaikan"',
    '"sebagaimana dinyatakan"',
    '"berdasarkan keterangan"'
];
BUANG_SAMBUNG.forEach((b) => { t = t.replace(b, ""); });
console.log("  ✅ SAMBUNG: padanan yang mengubah makna dibuang");

// ── PERBAIKAN 1: cegah kalimat terduplikasi di fungsi pecah() ──
const pecahLama = `function pecah(kalimat) {
    if (kalimat.length < 190) return kalimat;

    for (const s of [" sementara ", " sedangkan ", " dan juga ", " serta "]) {
        const i = kalimat.indexOf(s);
        if (i > 55 && i < kalimat.length - 35) {
            const depan = kalimat.slice(0, i).trim();
            const belakang = kalimat.slice(i + s.length).trim();
            if (depan.length > 35 && belakang.length > 25) {
                return \`\${depan}\${depan.endsWith(".") ? "" : "."} \${belakang.charAt(0).toUpperCase() + belakang.slice(1)}\`;
            }
        }
    }
    return kalimat;
}`;

const pecahBaru = `/**
 * Pecah kalimat panjang jadi dua, TANPA MENGGANDAKAN ISI.
 *
 * Kesalahan yang pernah terjadi: potongan depan tidak berakhir dengan titik,
 * lalu disambung begitu saja ke potongan belakang. Hasilnya pembaca melihat
 * pengulangan:
 *
 *   "...diunggah akun @helloapple di Dalam rekaman singkat yang diunggah
 *    akun @helloapple di Instagram..."
 *
 * Sekarang: potongan depan WAJIB berakhir dengan tanda baca, dan potongan
 * belakang harus benar-benar kalimat baru (diawali huruf besar, minimal
 * 4 kata). Kalau tidak memenuhi, kalimat dibiarkan utuh -- lebih baik
 * panjang daripada rusak.
 */
function pecah(kalimat) {
    if (kalimat.length < 190) return kalimat;

    for (const s of [" sementara ", " sedangkan ", " dan juga ", " serta "]) {
        const i = kalimat.indexOf(s);
        if (i < 55 || i > kalimat.length - 45) continue;

        let depan = kalimat.slice(0, i).trim();
        const belakang = kalimat.slice(i + s.length).trim();

        // Potongan belakang harus kalimat yang berdiri sendiri
        const kataBelakang = belakang.split(/\\s+/).filter(Boolean);
        if (kataBelakang.length < 5) continue;

        // Potongan depan harus berakhir dengan tanda baca
        if (!/[.!?]$/.test(depan)) depan += ".";

        // Potongan depan harus punya subjek+predikat (minimal 6 kata)
        if (depan.split(/\\s+/).filter(Boolean).length < 6) continue;

        // Jangan pecah kalau potongan belakang cuma lanjutan dari "yang"
        if (/^yang\\b/i.test(belakang)) continue;

        return depan + " " + belakang.charAt(0).toUpperCase() + belakang.slice(1);
    }
    return kalimat;
}`;

t = t.replace(pecahLama, pecahBaru);
console.log("  ✅ pecah(): penggandaan isi dicegah");

fs.writeFileSync(F_TULIS, t, "utf8");

// ══════════════════════════════════════════════════════════════════════
// PERBAIKAN 3: foto tidak boleh kembar dalam satu berita
// ══════════════════════════════════════════════════════════════════════

const F_FOTO = path.join(__dirname, "lib-foto-nyambung.js");
let f = fs.readFileSync(F_FOTO, "utf8");

const cariLama = `    // Buang kembar, urutkan dari yang paling cocok
    const unik = new Map();
    kandidat.forEach((k) => { if (!unik.has(k.url)) unik.set(k.url, k); });

    return [...unik.values()].sort((a, b) => b.skor - a.skor).slice(0, maks);`;

const cariBaru = `    // Buang kembar, urutkan dari yang paling cocok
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
        .replace(/\\.(jpg|jpeg|png|webp)$/i, "")
        .replace(/[-_ ]*\\d+$/, "")          // buang nomor urut di ujung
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

    return hasil;`;

f = f.replace(cariLama, cariBaru);
fs.writeFileSync(F_FOTO, f, "utf8");
console.log("  ✅ cariFoto(): foto kembar dalam satu berita dicegah");

console.log("");
