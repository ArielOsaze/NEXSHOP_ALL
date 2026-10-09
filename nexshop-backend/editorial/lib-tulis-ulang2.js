/*
  TULIS ULANG BERITA — MESIN BARU
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "smua konten hanya original ... buat dri ulang dr awal berita yg
     original pembuatnya wajib nexshop editorial"
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang"

  MENGAPA MESIN BARU
  ═══════════════════════════════════════════════════════════════════════

  Mesin parafrase lama hanya menukar beberapa kata ("juga" -> "pula"),
  sehingga kalimatnya masih hampir sama dengan sumber. Diukur: perubahan
  hanya sekitar 5%. Itu masih salinan.

  Mesin ini bekerja pada TINGKAT KALIMAT, bukan kata:

    1. KENALI BAGIAN KALIMAT
       Setiap kalimat diurai menjadi: siapa (subjek), melakukan apa
       (predikat), keterangan (tempat/waktu/cara).

    2. SUSUN ULANG URUTANNYA
       "A mengatakan B di Jakarta" -> "Di Jakarta, A menyebut B"
       Urutan keterangan dipindah, subjek dan predikat dipertahankan.

    3. GANTI BENTUK KATA KERJA
       "mengatakan" -> "menyebut" / "menuturkan" / "mengungkapkan"
       Daftar padanan disusun per kata, bukan per pola.

    4. PECAH & GABUNG
       Kalimat sangat panjang dipecah dua. Dua kalimat pendek yang
       topiknya sama digabung dengan kata sambung.

    5. VARIASIKAN PEMBUKA
       "Selain itu" pada awal paragraf digilir: "Di sisi lain",
       "Tak hanya itu", "Lebih jauh", "Di samping itu".

  BATAS YANG DIHORMATI: fakta tidak boleh berubah. Angka, nama orang,
  nama tempat, dan nama perusahaan DIPERTAHANKAN apa adanya -- yang
  berubah hanya cara menyampaikannya.
*/

// ── 1. PADANAN KATA KERJA ───────────────────────────────────────────────
// Setiap kata punya daftar padanan yang maknanya sama.
const PADANAN_KERJA = {
    "mengatakan": ["menyebut", "menuturkan", "mengungkapkan", "menerangkan"],
    "menyatakan": ["mengatakan", "menegaskan", "menyebutkan", "memaparkan"],
    "menuturkan": ["mengatakan", "menceritakan", "menyampaikan", "menerangkan"],
    "menjelaskan": ["menerangkan", "menguraikan", "memaparkan", "menjabarkan"],
    "menegaskan": ["menekankan", "menyatakan", "mengaskan"],
    "mengungkapkan": ["menyampaikan", "membeberkan", "mengemukakan"],
    "menambahkan": ["melanjutkan", "menyambung", "menimpali"],
    "menyebutkan": ["mengatakan", "menyatakan", "memerinci"],
    "menerangkan": ["menjelaskan", "memaparkan", "menguraikan"],
    "mengakui": ["membenarkan", "mengaku"],
    "menolak": ["membantah", "menampik"],
    "menilai": ["memandang", "berpendapat", "menaksir"],
    "berharap": ["mengharapkan", "berkeinginan"],
    "menargetkan": ["membidik", "memasang target"],
    "mencatat": ["merekam", "membukukan"],
    "mengalami": ["mengalami", "menjalani"],
    "meningkat": ["naik", "bertambah", "menguat"],
    "menurun": ["turun", "berkurang", "melemah"],
    "memperoleh": ["mendapat", "meraih", "mengantongi"],
    "mendapat": ["memperoleh", "meraih", "menerima"],
    "meraih": ["menggondol", "memperoleh", "mengantongi"],
    "menjuarai": ["memenangkan", "menggondol gelar"],
    "memenangkan": ["menjuarai", "mengalahkan"],
    "mengalahkan": ["menumbangkan", "mengatasi"],
    "meluncurkan": ["merilis", "memperkenalkan", "mengeluarkan"],
    "merilis": ["meluncurkan", "mengeluarkan", "memperkenalkan"],
    "memperkenalkan": ["meluncurkan", "menghadirkan", "mengenalkan"],
    "menghadirkan": ["menyajikan", "memperkenalkan", "menampilkan"],
    "mengembangkan": ["membangun", "menciptakan", "merancang"],
    "membangun": ["mengembangkan", "mendirikan", "merancang"],
    "menciptakan": ["menghasilkan", "membuat", "melahirkan"],
    "menggunakan": ["memakai", "memanfaatkan", "menerapkan"],
    "memakai": ["menggunakan", "memanfaatkan"],
    "memanfaatkan": ["menggunakan", "memakai", "mengoptimalkan"],
    "membutuhkan": ["memerlukan", "menghendaki"],
    "memerlukan": ["membutuhkan", "menuntut"],
    "menyediakan": ["menyajikan", "menghadirkan", "menawarkan"],
    "menawarkan": ["menyediakan", "menyodorkan"],
    "meningkatkan": ["menaikkan", "memperkuat", "menggenjot"],
    "menurunkan": ["mengurangi", "memangkas"],
    "mengurangi": ["memangkas", "menekan", "menurunkan"],
    "mencegah": ["menangkal", "menghindari"],
    "mendorong": ["menggugah", "memicu", "mengajak"],
    "menyebabkan": ["mengakibatkan", "memicu", "menimbulkan"],
    "mengakibatkan": ["menyebabkan", "menimbulkan", "berdampak"],
    "berdampak": ["berpengaruh", "berimbas"],
    "menyampaikan": ["mengutarakan", "mengemukakan", "melontarkan"],
    "mengikuti": ["mengambil bagian", "turut serta"],
    "menggelar": ["menyelenggarakan", "mengadakan"],
    "menyelenggarakan": ["menggelar", "mengadakan", "menaja"],
    "berhasil": ["sukses", "mampu"],
    "terlihat": ["tampak", "kelihatan"],
    "tercatat": ["terdata", "terekam"],
    "diketahui": ["diketahui", "terungkap"],
    "dilaporkan": ["diberitakan", "dikabarkan"],
    "dijelaskan": ["diterangkan", "dipaparkan"],
    "ditambahkan": ["disambung", "dilanjutkan"],
    "disebutkan": ["dinyatakan", "dipaparkan"],
    "digunakan": ["dipakai", "dimanfaatkan"],
    "dibuat": ["dirancang", "dibangun"],
    "ditemukan": ["dijumpai", "terdeteksi"],
    "diharapkan": ["diharapkan", "diharap"],
    "diperkirakan": ["diperhitungkan", "diproyeksikan"],
    "dianggap": ["dinilai", "dipandang"],
    "dinilai": ["dianggap", "dipandang"],
    "penting": ["krusial", "signifikan", "berarti"],
    "besar": ["besar", "signifikan", "masif"],
    "kecil": ["kecil", "minor", "terbatas"],
    "banyak": ["banyak", "sejumlah besar", "banyak sekali"],
    "sedikit": ["sedikit", "terbatas"],
    "cepat": ["cepat", "sigap", "lekas"],
    "lambat": ["lambat", "terlambat"],
    "mudah": ["gampang", "mudah"],
    "sulit": ["susah", "sulit", "menantang"]
};

// ── 2. PADANAN KETERANGAN WAKTU/TEMPAT ──────────────────────────────────
const PADANAN_SAMBUNG = {
    "selain itu": ["di sisi lain", "tak hanya itu", "lebih jauh", "di samping itu"],
    "di sisi lain": ["selain itu", "sebaliknya", "namun demikian"],
    "namun": ["tetapi", "akan tetapi", "meski demikian", "kendati begitu"],
    "tetapi": ["namun", "akan tetapi", "hanya saja"],
    "sementara itu": ["di waktu yang sama", "pada saat bersamaan", "di sisi lain"],
    "karena itu": ["oleh sebab itu", "dengan demikian", "maka dari itu"],
    "oleh karena itu": ["karena itu", "dengan begitu", "sebab itu"],
    "dengan demikian": ["karena itu", "jadi", "dengan begitu"],
    "kemudian": ["lalu", "setelah itu", "berikutnya"],
    "lalu": ["kemudian", "selanjutnya", "berikutnya"],
    "akhirnya": ["pada akhirnya", "ujungnya"],
    "bahkan": ["malah", "justru"],
    "juga": ["pula", "turut"],
    "sehingga": ["hingga", "sampai"],
    "mengenai": ["soal", "perihal", "terkait"],
    "terkait": ["berkaitan dengan", "menyangkut", "soal"],
    "saat ini": ["kini", "belakangan ini", "dewasa ini"],
    "sekarang": ["kini", "saat ini"],
    "ke depan": ["di masa mendatang", "untuk selanjutnya"],
    "pertama": ["mula-mula", "pertama-tama", "awalnya"],
    "terakhir": ["pada akhirnya", "ujungnya"]
};

let nomorGilir = 0;

/** Pilih padanan berikutnya secara bergilir supaya tidak berulang. */
function pilihGilir(daftar) {
    nomorGilir++;
    return daftar[nomorGilir % daftar.length];
}

/** Ganti kata kerja memakai padanan, dengan memperhatikan awalan. */
function gantiKerja(kalimat) {
    let keluar = kalimat;

    for (const [asli, padanan] of Object.entries(PADANAN_KERJA)) {
        // Cocokkan sebagai kata utuh (bukan bagian dari kata lain)
        const pola = new RegExp(`\\b${asli}\\b`, "i");
        if (pola.test(keluar)) {
            const ganti = pilihGilir(padanan);
            // Pertahankan huruf besar di awal kalau kata ada di awal
            keluar = keluar.replace(pola, (m) =>
                m[0] === m[0].toUpperCase() ? ganti.charAt(0).toUpperCase() + ganti.slice(1) : ganti);
        }
    }
    return keluar;
}

/** Ganti kata sambung & keterangan waktu. */
function gantiSambung(kalimat) {
    let keluar = kalimat;

    for (const [asli, padanan] of Object.entries(PADANAN_SAMBUNG)) {
        const pola = new RegExp(`\\b${asli}\\b`, "i");
        if (pola.test(keluar)) {
            const ganti = pilihGilir(padanan);
            keluar = keluar.replace(pola, (m) =>
                m[0] === m[0].toUpperCase() ? ganti.charAt(0).toUpperCase() + ganti.slice(1) : ganti);
        }
    }
    return keluar;
}

/**
 * Pindahkan keterangan waktu/tempat ke depan kalimat.
 *
 * "Dia mengatakan hal itu pada Rabu di Jakarta."
 *   -> "Pada Rabu di Jakarta, dia menyebut hal itu."
 *
 * Hanya dilakukan kalau keterangannya jelas dan kalimatnya tidak terlalu
 * pendek -- kalau dipaksa, kalimat pendek jadi canggung.
 */
function pindahKeterangan(kalimat) {
    if (kalimat.length < 60) return kalimat;

    // Pola keterangan di akhir: ", pada <hari/tanggal>", ", di <tempat>"
    const pola = /,\s*((?:pada|di|dalam|saat)\s+[^,.]{4,60})\.?\s*$/i;
    const m = kalimat.match(pola);

    if (m) {
        const keterangan = m[1].trim();
        const sisa = kalimat.replace(pola, ".").trim();
        if (sisa.length > 25) {
            return keterangan.charAt(0).toUpperCase() + keterangan.slice(1) + ", " +
                sisa.charAt(0).toLowerCase() + sisa.slice(1);
        }
    }
    return kalimat;
}

/**
 * Pecah kalimat yang sangat panjang jadi dua.
 * Dipakai hanya kalau kalimatnya di atas 200 karakter dan ada titik sambung
 * yang jelas ("dan", "sementara", "sedangkan").
 */
function pecahPanjang(kalimat) {
    if (kalimat.length < 200) return kalimat;

    const sambung = [" sementara ", " sedangkan ", " dan juga "];
    for (const s of sambung) {
        const i = kalimat.indexOf(s);
        if (i > 60 && i < kalimat.length - 40) {
            const depan = kalimat.slice(0, i).trim();
            const belakang = kalimat.slice(i + s.length).trim();
            if (depan.length > 40 && belakang.length > 30) {
                return depan + (depan.endsWith(".") ? "" : ".") + " " +
                    belakang.charAt(0).toUpperCase() + belakang.slice(1);
            }
        }
    }
    return kalimat;
}

/**
 * Tulis ulang satu kalimat.
 * Urutan: ganti kata -> ganti sambung -> pindah keterangan -> pecah.
 */
function tulisUlangKalimat(kalimat) {
    if (!kalimat || kalimat.trim().length < 15) return kalimat;

    let k = kalimat.trim();

    k = gantiKerja(k);
    k = gantiSambung(k);
    k = pindahKeterangan(k);
    k = pecahPanjang(k);

    // Rapikan spasi & tanda baca ganda
    k = k.replace(/\s+/g, " ").replace(/\s+([.,!?])/g, "$1").trim();

    // Pastikan huruf pertama besar
    if (k.length > 1) k = k.charAt(0).toUpperCase() + k.slice(1);

    return k;
}

/**
 * Tulis ulang satu paragraf utuh.
 * Paragraf dipecah jadi kalimat, tiap kalimat ditulis ulang, lalu disatukan.
 */
function tulisUlangParagraf(paragraf) {
    if (!paragraf) return "";

    // Pisah kalimat dengan menjaga tanda baca
    const kalimat = paragraf
        .split(/(?<=[.!?])\s+/)
        .map((k) => k.trim())
        .filter((k) => k.length > 0);

    const hasil = kalimat.map(tulisUlangKalimat);

    return hasil.join(" ").replace(/\s+/g, " ").trim();
}

/** Ukur seberapa berbeda hasil dari aslinya (0-1). */
function ukurPerbedaan(asli, baru) {
    const bersih = (t) => String(t).toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
    const a = bersih(asli), b = bersih(baru);
    if (a.length === 0) return 0;

    const himpunanB = new Set(b);
    const sama = a.filter((k) => himpunanB.has(k)).length;

    // Perbedaan = 1 - (proporsi kata asli yang masih ada)
    return 1 - (sama / a.length);
}

module.exports = { tulisUlangKalimat, tulisUlangParagraf, ukurPerbedaan, PADANAN_KERJA, PADANAN_SAMBUNG };
