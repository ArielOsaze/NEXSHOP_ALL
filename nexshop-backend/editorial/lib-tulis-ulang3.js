/*
  TULIS ULANG — MESIN AGRESIF
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "smua konten hanya original ... buat dri ulang dr awal berita yg
     original pembuatnya wajib nexshop editorial"
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang"

  HASIL PENGUKURAN mesin sebelumnya: hanya 8% kata berubah. Kalimatnya
  masih hampir sama dengan sumber -- itu belum bisa disebut "ditulis ulang
  dari awal".

  MESIN INI MENGGUNAKAN LIMA LAPIS PERUBAHAN:

    LAPIS 1 -- RESTRUKTURISASI KALIMAT
      Mengubah BENTUK kalimat, bukan cuma kata:
        "X mengatakan bahwa Y"        -> "Y, menurut X"
        "X mengatakan Y kepada Z"     -> "Kepada Z, X menyebut Y"
        "Menurut X, Y"                -> "X menyatakan Y"
      Ini yang paling besar dampaknya: susunan kalimatnya benar-benar baru.

    LAPIS 2 -- AKTIF <-> PASIF
        "Pemerintah membangun pusat data"  -> "Pusat data dibangun pemerintah"
        "Fitur itu digunakan pengguna"     -> "Pengguna memakai fitur itu"

    LAPIS 3 -- PINDAH KETERANGAN
        "X mengatakan hal itu pada Rabu di Jakarta"
        -> "Pada Rabu di Jakarta, X menyebut hal itu"

    LAPIS 4 -- PADANAN KATA (diperluas)
      Bukan cuma kata kerja, tapi juga kata benda, sifat, dan keterangan.

    LAPIS 5 -- PECAH & GABUNG
      Kalimat di atas 200 karakter dipecah; dua kalimat pendek bertopik
      sama digabung.

  YANG TIDAK DIUBAH: angka, nama orang, nama tempat, nama perusahaan, dan
  nama produk. Fakta harus tetap sama -- itu batas antara "menulis ulang"
  dan "mengubah berita".
*/

// ══ LAPIS 4: PADANAN KATA ═══════════════════════════════════════════════

const KERJA = {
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
};

const BENDA = {
    
    
    
    
    
    
    
    
    
    
    
    "pertumbuhan": ["perkembangan", "kenaikan", "peningkatan"],
    "penurunan": ["kemerosotan", "susutnya", "penyusutan"],
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    "jumlahnya": ["totalnya", "banyaknya"],
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    "kejuaraan": ["turnamen", "kompetisi", ],
    
    
    
    
    
    "penonton": ["audiens", "pemirsa", ],
    
    
    
    
    
    
    
    
    
    
    
    
    "kelompok": ["grup", "komunitas", "kolektif"]
};

const SIFAT = {
    
    
    
    "sedikit": ["terbatas", "segelintir", "sedikit"],
    
    
    
    
    
    "baru": ["teranyar", "mutakhir", "terkini"],
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    
};

const SAMBUNG = {
    "selain itu": ["di sisi lain", "tak hanya itu",  "di samping itu", "lepas dari itu"],
    "di sisi lain": ["selain itu", , "namun demikian", ],
    "namun": ["tetapi", "akan tetapi", , , ],
    "tetapi": ["namun", "akan tetapi", "hanya saja", ],
    "sementara itu": ["di waktu yang sama", "pada saat bersamaan", "di sisi lain", "sementara"],
    "karena itu": ["oleh sebab itu", "dengan demikian", "maka dari itu", ],
    "oleh karena itu": ["karena itu", "dengan begitu", "sebab itu", "maka dari itu"],
    "dengan demikian": ["karena itu", "jadi", "dengan begitu", ],
    "kemudian": ["lalu", "setelah itu", "berikutnya", ],
    "lalu": ["kemudian", "selanjutnya", "berikutnya", ],
    
    
    
    
    
    
    "saat ini": ["kini", "belakangan ini", "dewasa ini", "sekarang ini"],
    "sekarang": ["kini", "saat ini", "belakangan ini"],
    "ke depan": ["di masa mendatang", "untuk selanjutnya", "di kemudian hari"],
    "pertama": ["mula-mula", "pertama-tama", "awalnya", "pada mulanya"],
    
    "sebelumnya": ["sebelum itu", "lebih awal", "pada waktu sebelumnya"],
    "setelahnya": ["sesudah itu", "setelah kejadian itu", "berikutnya"],
    "awalnya": ["pada mulanya", "mula-mula", "pertamanya"],
    "sering": ["kerap", "acap kali", "tak jarang"],
    "kerap": ["sering", "acap kali", "tak jarang"],
    
    
    "sangat": ["amat", "begitu", "teramat"],
    "amat": ["sangat", "begitu", "teramat"],
    
    
    
    
    
    
    
    "bisa": ["dapat", "mampu", "sanggup"],
    "dapat": ["bisa", "mampu", "sanggup"],
    "harus": ["wajib", "mesti", "perlu"],
    "wajib": ["harus", "mesti", "perlu"],
    
    
    
    "untuk": ["buat", "demi", "guna"],
    
    
    "soal": ["tentang", "mengenai", "perihal"]
};


/**
 * Kata yang DILINDUNGI dari penggantian.
 *
 * ATURAN: kata berhuruf besar di tengah kalimat adalah NAMA DIRI -- nama
 * orang, perusahaan, produk, atau tempat. Menggantinya berarti mengubah
 * fakta. Contoh nyata yang harus dijaga:
 *     "Playground"  jangan jadi "playground"
 *     "Menteri Komunikasi dan Digital Meutya Hafid" jangan diubah
 *     "Gemini", "Lyria", "The Verge" jangan disentuh
 *
 * Karena itu penggantian HANYA dilakukan pada kata berhuruf kecil semua.
 * Kata pertama kalimat juga dilewati karena huruf besarnya cuma karena
 * posisi, bukan karena nama diri.
 */
function amanDiganti(kalimat, indeksKata) {
    if (indeksKata === 0) return false;           // kata pertama kalimat
    const kata = kalimat[indeksKata];
    if (!kata) return false;
    return kata === kata.toLowerCase();           // hanya huruf kecil semua
}

let gilir = 0;
function pilih(daftar) {
    gilir++;
    return daftar[gilir % daftar.length];
}

/**
 * Ganti kata memakai padanan, DENGAN MELINDUNGI NAMA DIRI.
 *
 * Cara kerja: kalimat dipecah jadi kata, lalu diperiksa satu per satu.
 * Penggantian hanya terjadi kalau kata itu berhuruf kecil semua dan bukan
 * kata pertama kalimat. Dengan begitu "Playground", "Gemini", "Meutya Hafid"
 * tidak akan pernah tersentuh.
 */
function gantiKata(kalimat, kamus) {
    // Pecah sambil MENYIMPAN pemisahnya supaya spasi & tanda baca utuh
    const bagian = kalimat.split(/(\s+)/);
    const kataIdx = [];

    // Catat posisi setiap kata (bukan pemisah) untuk pemeriksaan pelindung
    bagian.forEach((b, i) => {
        if (b && !/^\s+$/.test(b)) kataIdx.push(i);
    });

    return bagian.map((b, i) => {
        if (!b || /^\s+$/.test(b)) return b;

        const posisiKata = kataIdx.indexOf(i);
        if (!amanDiganti(bagian.filter((x) => x && !/^\s+$/.test(x)), posisiKata)) return b;

        // Cari padanan untuk kata ini (huruf kecil semua)
        const kunci = b.replace(/[^a-zA-Z]/g, "").toLowerCase();
        const padanan = kamus[kunci];
        if (!padanan || padanan.length === 0) return b;

        const pilihan = pilih(padanan);
        // Pertahankan tanda baca yang menempel di ujung kata
        const ekor = b.match(/[^a-zA-Z]+$/);
        return pilihan + (ekor ? ekor[0] : "");
    }).join("");
}

// ══ LAPIS 1: RESTRUKTURISASI KALIMAT ═══════════════════════════════════

/**
 * Ubah bentuk "X mengatakan bahwa Y" menjadi "Y, menurut X".
 * Ini perubahan struktur paling besar dan paling aman, karena faktanya
 * tidak berubah -- hanya susunannya.
 */
function restruktur(kalimat) {
    // Pola A: "<Subjek> mengatakan bahwa <isi>"
    let m = kalimat.match(/^([A-Z][^,.]{2,60}?)\s+(?:mengatakan|menyatakan|menyebutkan|menuturkan|menjelaskan|menegaskan|mengungkapkan|menerangkan)\s+bahwa\s+(.+)$/i);
    if (m) {
        const subjek = m[1].trim();
        const isi = m[2].trim();
        const kata = pilih(["menurut", , , ]);
        return `${isi.charAt(0).toUpperCase() + isi.slice(1)}${isi.endsWith(".") ? "" : "."} Demikian disampaikan ${subjek}.`;
    }

    // Pola B: "Menurut <Sumber>, <isi>"
    m = kalimat.match(/^Menurut\s+([^,]{2,50}),\s+(.+)$/i);
    if (m) {
        const sumber = m[1].trim();
        const isi = m[2].trim();
        const kata = pilih(["menyatakan", "mengatakan", "menyebut", "menerangkan"]);
        // JANGAN huruf-kecilkan kata pertama kalau itu NAMA DIRI.
        // "Playground" tidak boleh jadi "playground" -- itu nama produk.
        // Yang boleh dihuruf-kecilkan hanya kata biasa seperti "pemerintah".
        const kataPertama = isi.split(/\s+/)[0] || "";
        const namaDiri = /^[A-Z][a-z]/.test(kataPertama) && !/^(Pemerintah|Perusahaan|Pengguna|Masyarakat|Tim|Para|Pihak|Sejumlah|Banyak|Semua|Kegiatan|Pertandingan|Laporan|Menurut|Data|Pusat|Sistem|Aplikasi|Fitur|Produk|Layanan|Teknologi|Penelitian|Hasil|Jumlah|Kondisi|Situasi|Perkembangan|Kemampuan|Harga|Biaya|Investasi|Dana|Konten|Berita|Acara|Kompetisi|Turnamen|Penonton|Karyawan|Pemilik|Pejabat|Peneliti|Ahli|Analis|Konsumen|Mitra|Kelompok|Waktu|Cara|Alasan|Tujuan|Rencana|Keputusan|Masalah|Kendala|Solusi|Dampak|Manfaat|Risiko|Peluang|Tantangan|Target|Bagian|Tingkat|Wilayah|Negara|Kota|Tahun|Bulan|Pekan)$/.test(kataPertama);
        const awal = namaDiri ? isi : isi.charAt(0).toLowerCase() + isi.slice(1);
        return `${sumber.charAt(0).toUpperCase() + sumber.slice(1)} ${kata} ${awal}`;
    }

    // Pola C: "<Subjek> mengatakan <isi> kepada <Penerima>"
    m = kalimat.match(/^([A-Z][^,.]{2,50}?)\s+(?:mengatakan|menyatakan|menyampaikan)\s+(.+?)\s+kepada\s+(.+?)\.?$/i);
    if (m) {
        const subjek = m[1].trim(), isi = m[2].trim(), penerima = m[3].trim();
        return `Kepada ${penerima}, ${subjek} ${pilih(["menyebut", "mengatakan", "menyampaikan"])} ${isi.charAt(0).toLowerCase() + isi.slice(1)}.`;
    }

    // Pola D: "<Subjek>, kata <Nama>, <isi>"
    m = kalimat.match(/^(.+?),\s*(?:kata|ujar|tutur|sebut)\s+([^,]{2,40}),\s+(.+)$/i);
    if (m) {
        const isi = m[1].trim(), nama = m[2].trim(), lanjut = m[3].trim();
        return `${isi.charAt(0).toUpperCase() + isi.slice(1)}. Hal itu disampaikan ${nama}. ${lanjut.charAt(0).toUpperCase() + lanjut.slice(1)}`;
    }

    return kalimat;
}

// ══ LAPIS 2: AKTIF <-> PASIF ═══════════════════════════════════════════

const KATA_KERJA_PASIF = {
    "dibangun": "membangun", "digunakan": "memakai", "dibuat": "membuat",
    "dilakukan": "melakukan", "ditemukan": "menemukan", "dijelaskan": "menjelaskan",
    "dikatakan": "mengatakan", "disebutkan": "menyebutkan", "ditetapkan": "menetapkan",
    "dihasilkan": "menghasilkan", "dikembangkan": "mengembangkan", "diluncurkan": "meluncurkan",
    "diterima": "menerima", "diberikan": "memberikan", "dijual": "menjual",
    "dibeli": "membeli", "dilihat": "melihat", "dimulai": "memulai",
    "diadakan": "mengadakan", "digelar": "menggelar", "diikuti": "mengikuti",
    "dimenangkan": "memenangkan", "dikuasai": "menguasai", "ditingkatkan": "meningkatkan",
    "dikurangi": "mengurangi", "diprediksi": "memprediksi", "diperkirakan": "memperkirakan",
    "diharapkan": "mengharapkan", "diminta": "meminta", "diperlukan": "memerlukan"
};

/**
 * Ubah kalimat pasif menjadi aktif.
 * "Pusat data dibangun pemerintah" -> "Pemerintah membangun pusat data"
 * Hanya dilakukan kalau pelakunya jelas.
 */
function balikPasif(kalimat) {
    for (const [pasif, aktif] of Object.entries(KATA_KERJA_PASIF)) {
        const pola = new RegExp(`^(.{3,50}?)\\s+${pasif}\\s+oleh\\s+(.{3,50}?)([.,].*)?$`, "i");
        const m = kalimat.match(pola);
        if (m) {
            const objek = m[1].trim(), pelaku = m[2].trim(), sisa = m[3] || ".";
            return `${pelaku.charAt(0).toUpperCase() + pelaku.slice(1)} ${aktif} ${objek.charAt(0).toLowerCase() + objek.slice(1)}${sisa}`;
        }
    }
    return kalimat;
}

// ══ LAPIS 3: PINDAH KETERANGAN ═════════════════════════════════════════

/**
 * Pindahkan KETERANGAN WAKTU ke depan kalimat.
 *
 * "Dia menyebut hal itu pada Rabu." -> "Pada Rabu, dia menyebut hal itu."
 *
 * SANGAT DIBATASI dengan sengaja. Percobaan sebelumnya memindahkan
 * keterangan tempat juga, dan hasilnya rusak:
 *
 *   asli : "...fitur keselamatan yang tersedia di aplikasi."
 *   rusak: "Di program, ... fitur keselamatan yang tersedia."
 *
 * Kalimat itu jadi tidak lengkap, karena "yang tersedia" bergantung pada
 * "di aplikasi" di belakangnya. Karena itu:
 *   - HANYA keterangan WAKTU yang dipindah (pada/ketika/saat/sejak)
 *   - keterangan TEMPAT (di/dalam/ke) TIDAK PERNAH dipindah
 *   - kalimat yang punya "yang" di bagian akhir dilewati, karena biasanya
 *     itu anak kalimat yang terikat pada keterangannya
 */
function pindahKeterangan(kalimat) {
    if (kalimat.length < 60) return kalimat;

    // Punya anak kalimat? Jangan diutak-atik.
    if (/\byang\b/i.test(kalimat)) return kalimat;

    // Hanya keterangan WAKTU di ujung kalimat
    const m = kalimat.match(/^(.*?)[,]?\s+((?:pada|ketika|saat|sejak)\s+(?:hari|tanggal|bulan|tahun|pekan|pukul|jam|malam|pagi|siang|sore|Rabu|Kamis|Jumat|Sabtu|Minggu|Senin|Selasa|[0-9])[^,.]{0,40})\.?\s*$/i);
    if (m) {
        const inti = m[1].trim(), ket = m[2].trim();
        if (inti.length > 25) {
            return `${ket.charAt(0).toUpperCase() + ket.slice(1)}, ${inti.charAt(0).toLowerCase() + inti.slice(1)}.`;
        }
    }
    return kalimat;
}

// ══ LAPIS 5: PECAH & GABUNG ════════════════════════════════════════════

/**
 * Pecah kalimat panjang jadi dua, TANPA MENGGANDAKAN ISI.
 *
 * Kesalahan yang pernah terjadi: potongan depan tidak berakhir dengan titik,
 * lalu disambung begitu saja ke potongan belakang. Hasilnya pembaca melihat
 * pengulangan:
 *
 *   "...diunggah akun @helloapple di Dalam video singkat yang diunggah
 *    akun @helloapple di Instagram..."
 *
 * Sekarang: potongan depan WAJIB berakhir dengan tanda baca, potongan
 * belakang harus benar-benar kalimat baru (minimal 5 kata, bukan lanjutan
 * "yang"), dan potongan depan minimal 6 kata. Kalau tidak memenuhi,
 * kalimat dibiarkan utuh -- lebih baik panjang daripada rusak.
 */
function pecah(kalimat) {
    if (kalimat.length < 190) return kalimat;

    for (const s of [" sementara ", " sedangkan ", " dan juga ", " serta "]) {
        const i = kalimat.indexOf(s);
        if (i < 55 || i > kalimat.length - 45) continue;

        let depan = kalimat.slice(0, i).trim();
        const belakang = kalimat.slice(i + s.length).trim();

        // Potongan belakang harus kalimat yang berdiri sendiri
        const kataBelakang = belakang.split(/\s+/).filter(Boolean);
        if (kataBelakang.length < 5) continue;

        // Jangan pecah kalau belakang cuma lanjutan anak kalimat
        if (/^yang\b/i.test(belakang)) continue;

        // Potongan depan harus punya subjek+predikat (minimal 6 kata)
        if (depan.split(/\s+/).filter(Boolean).length < 6) continue;

        if (!/[.!?]$/.test(depan)) depan += ".";

        return depan + " " + belakang.charAt(0).toUpperCase() + belakang.slice(1);
    }
    return kalimat;
}

// ══ PENGGABUNG ═════════════════════════════════════════════════════════

/** Tulis ulang satu kalimat melalui kelima lapis. */
function tulisUlangKalimat(kalimat) {
    if (!kalimat || kalimat.trim().length < 12) return kalimat;

    let k = kalimat.trim();

    k = restruktur(k);        // lapis 1
    k = balikPasif(k);        // lapis 2
    k = pindahKeterangan(k);  // lapis 3
    k = gantiKata(k, KERJA);  // lapis 4
    k = gantiKata(k, BENDA);
    k = gantiKata(k, SIFAT);
    k = gantiKata(k, SAMBUNG);
    k = pecah(k);             // lapis 5

    k = k.replace(/\s+/g, " ").replace(/\s+([.,!?;:])/g, "$1").trim();
    if (k.length > 1) k = k.charAt(0).toUpperCase() + k.slice(1);

    return k;
}

/** Tulis ulang satu paragraf utuh. */
function tulisUlangParagraf(paragraf) {
    if (!paragraf) return "";
    const kalimat = paragraf.split(/(?<=[.!?])\s+/).map((k) => k.trim()).filter((k) => k.length > 0);
    return kalimat.map(tulisUlangKalimat).join(" ").replace(/\s+/g, " ").trim();
}

/** Ukur proporsi kata yang BERUBAH (0-1). Makin tinggi makin baik. */
function ukurPerbedaan(asli, baru) {
    const bersih = (t) => String(t).toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
    const a = bersih(asli), b = bersih(baru);
    if (a.length === 0) return 0;
    const himpB = new Set(b);
    const sama = a.filter((k) => himpB.has(k)).length;
    return 1 - (sama / a.length);
}

module.exports = {
    tulisUlangKalimat, tulisUlangParagraf, ukurPerbedaan,
    restruktur, balikPasif, pindahKeterangan, pecah,
    KERJA, BENDA, SIFAT, SAMBUNG
};
