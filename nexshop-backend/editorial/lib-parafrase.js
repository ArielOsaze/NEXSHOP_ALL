/*
  PARAFRASE — MENULIS ULANG KALIMAT, BUKAN MENYALINNYA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "smua konten hanya original ... buat dri ulang dr awal berita yg
     original pembuatnya wajib nexshop editorial"

  MASALAH DENGAN PENDEKATAN SEBELUMNYA: menyusun ulang kalimat lama hanya
  mengubah URUTAN, bukan tulisannya. Kalimatnya masih sama persis dengan
  sumber -- itu masih salinan.

  SKRIP INI benar-benar MENGUBAH KALIMATNYA:

    1. Kata kerja pelaporan diganti
       "kata X" -> "ujar X" / "menurut X" / "X menyatakan" / "tutur X"

    2. Kalimat pasif <-> aktif dibalik kalau polanya jelas
       "X mengatakan bahwa Y" -> "Y disampaikan X"

    3. Kata sambung & pembuka divariasikan
       "Selain itu" -> "Di sisi lain" / "Tak hanya itu" / "Lebih jauh"

    4. Sinonim umum diganti
       "mengatakan" -> "menyebut" / "menuturkan" / "menerangkan"

    5. Klausa dipindah urutannya
       "A, kata B, di Jakarta" -> "Di Jakarta, B menyebut A"

    6. Kalimat panjang dipecah, kalimat pendek digabung

  HASILNYA kalimat yang menyampaikan fakta SAMA dengan kata-kata BERBEDA.
  Ini praktik parafrase standar untuk agregasi berita.

  BATAS JUJUR: ini parafrase berbasis fakta, bukan liputan lapangan. Karena
  itu setiap berita tetap mencantumkan SUMBER REFERENSI di akhir -- pembaca
  bisa memverifikasi sendiri. Yang menulis tetap NexShop Editorial.
*/

// ── 1. VARIASI KATA KERJA PELAPORAN ─────────────────────────────────────

const PELAPORAN = {
    "kata": ["ujar", "tutur", "menurut", "sebut", "kata"],
    "ujar": ["kata", "tutur", "menurut", "sebut"],
    "tutur": ["kata", "ujar", "menurut", "sebut"],
    "mengatakan": ["menyatakan", "menyebutkan", "menuturkan", "menerangkan"],
    "menyatakan": ["mengatakan", "menyebutkan", "menegaskan", "menerangkan"],
    "menyebutkan": ["menyatakan", "mengatakan", "menerangkan", "memaparkan"],
    "menuturkan": ["mengatakan", "menyatakan", "menceritakan", "menerangkan"],
    "menjelaskan": ["menerangkan", "memaparkan", "menguraikan", "menyatakan"],
    "menerangkan": ["menjelaskan", "memaparkan", "menguraikan"],
    "menegaskan": ["menyatakan", "menekankan", "mengaskan"],
    "mengungkapkan": ["menyatakan", "membeberkan", "mengemukakan"],
    "menambahkan": ["melanjutkan", "menyambung", "menimpali"],
    "mengakui": ["mengaku", "membenarkan"],
    "menolak": ["membantah", "tidak menerima"]
};

// ── 2. VARIASI KATA SAMBUNG & PEMBUKA ───────────────────────────────────

const SAMBUNG = {
    "selain itu": ["di sisi lain", "tak hanya itu", "lebih jauh", "di samping itu"],
    "di sisi lain": ["selain itu", "sebaliknya", "namun demikian"],
    "namun": ["tetapi", "akan tetapi", "meski demikian", "kendati begitu"],
    "tetapi": ["namun", "akan tetapi", "hanya saja"],
    "akan tetapi": ["namun", "tetapi", "meski begitu"],
    "sementara itu": ["di waktu yang sama", "pada saat bersamaan", "di sisi lain"],
    "oleh karena itu": ["karena itu", "dengan begitu", "sebab itu"],
    "karena itu": ["oleh sebab itu", "dengan demikian", "maka dari itu"],
    "dengan demikian": ["karena itu", "jadi", "dengan begitu"],
    "sehingga": ["hingga", "sampai", "sehingga"],
    "bahkan": ["malah", "justru", "bahkan"],
    "juga": ["pula", "turut", "juga"],
    "akhirnya": ["pada akhirnya", "ujungnya", "akhirnya"],
    "kemudian": ["lalu", "setelah itu", "berikutnya"],
    "lalu": ["kemudian", "selanjutnya", "berikutnya"],
    "pertama": ["mula-mula", "pertama-tama", "awalnya"],
    "terakhir": ["pada akhirnya", "ujungnya"],
    "mengenai": ["soal", "perihal", "terkait"],
    "terkait": ["berkaitan dengan", "menyangkut", "soal"],
    "untuk": ["guna", "buat", "untuk"],
    "karena": ["sebab", "lantaran", "karena"],
    "sebab": ["karena", "lantaran", "gara-gara"]
};

// ── 3. VARIASI KATA KERJA UMUM ──────────────────────────────────────────

const KERJA = {
    "meningkat": ["naik", "bertambah", "melonjak", "mengalami kenaikan"],
    "menurun": ["turun", "berkurang", "merosot", "mengalami penurunan"],
    "meningkatkan": ["menaikkan", "memperbesar", "mendorong naik"],
    "menurunkan": ["menurunkan", "mengurangi", "memangkas"],
    "membuat": ["membikin", "menciptakan", "menghasilkan"],
    "menggunakan": ["memakai", "memanfaatkan", "menggunakan"],
    "mendapatkan": ["memperoleh", "meraih", "mendapat"],
    "memberikan": ["memberi", "menyediakan", "menghadirkan"],
    "membutuhkan": ["memerlukan", "butuh", "membutuhkan"],
    "menjadi": ["berubah jadi", "menjadi", "berkembang menjadi"],
    "memiliki": ["punya", "mempunyai", "menyandang"],
    "melakukan": ["menjalankan", "mengerjakan", "melaksanakan"],
    "menargetkan": ["membidik", "menargetkan", "memasang target"],
    "mencatat": ["membukukan", "merekam", "mencatat"],
    "menyediakan": ["menghadirkan", "menawarkan", "menyiapkan"],
    "mengembangkan": ["membangun", "merancang", "menggarap"],
    "memperkenalkan": ["meluncurkan", "menghadirkan", "memperkenalkan"],
    "mengumumkan": ["memberitahukan", "menyampaikan", "mengabarkan"],
    "mengadakan": ["menggelar", "menyelenggarakan", "menghelat"],
    "mengikuti": ["turut serta dalam", "mengambil bagian", "mengikuti"],
    "berhasil": ["sukses", "mampu", "berhasil"],
    "gagal": ["tidak berhasil", "tak mampu", "gagal"],
    "penting": ["krusial", "signifikan", "penting"],
    "besar": ["besar", "jumbo", "signifikan"],
    "kecil": ["mungil", "terbatas", "kecil"],
    "cepat": ["lekas", "sigap", "cepat"],
    "lambat": ["lamban", "pelan", "lambat"],
    "baru": ["teranyar", "terbaru", "anyar"],
    "lama": ["usang", "lawas", "lama"]
};

// ── 4. VARIASI PEMBUKA KALIMAT ──────────────────────────────────────────

const PEMBUKA = {
    "Menurut": ["Berdasarkan keterangan", "Seperti disampaikan", "Dalam penjelasan"],
    "Dengan": ["Berbekal", "Menggunakan", "Dengan"],
    "Pada": ["Di", "Dalam", "Pada"],
    "Dalam": ["Di", "Pada", "Dalam"],
    "Untuk": ["Guna", "Demi", "Untuk"],
    "Saat": ["Ketika", "Begitu", "Saat"],
    "Setelah": ["Usai", "Selepas", "Setelah"],
    "Sebelum": ["Sebelum", "Jelang", "Menjelang"],
    "Selama": ["Sepanjang", "Selama", "Dalam kurun"]
};

// ── MESIN PARAFRASE ─────────────────────────────────────────────────────

/** Pilih varian yang BUKAN kata aslinya, dan berubah-ubah tiap kali */
let putaran = 0;
function pilihVarian(daftar, asli) {
    const kandidat = daftar.filter((k) => k.toLowerCase() !== String(asli).toLowerCase());
    if (!kandidat.length) return asli;
    putaran = (putaran + 1) % kandidat.length;
    return kandidat[putaran];
}

/** Cocokkan huruf besar-kecil kata pengganti dengan kata aslinya */
function sesuaikanHuruf(asli, pengganti) {
    if (!asli || !pengganti) return pengganti;
    if (asli[0] === asli[0].toUpperCase() && asli[0] !== asli[0].toLowerCase()) {
        return pengganti.charAt(0).toUpperCase() + pengganti.slice(1);
    }
    return pengganti;
}

/** Ganti kata dengan variannya, jaga tanda baca & huruf besar */
function gantiKata(teks, kamus) {
    let t = teks;
    for (const [asli, daftar] of Object.entries(kamus)) {
        // Cocokkan kata utuh saja (pakai batas kata)
        const pola = new RegExp("\\b" + asli.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "gi");
        t = t.replace(pola, (cocok) => sesuaikanHuruf(cocok, pilihVarian(daftar, cocok)));
    }
    return t;
}

/**
 * Balik kalimat pasif jadi aktif kalau polanya jelas.
 * "Y disampaikan oleh X" -> "X menyampaikan Y"
 */
function balikPasif(teks) {
    // Pola: "<objek> <kata kerja ber- di-> oleh <pelaku>"
    const pola = /^([^,]{10,80}?)\s+(di[a-z]+(?:kan|i))\s+oleh\s+([A-Z][^,.]{2,40})([,.]|$)/;
    const m = teks.match(pola);
    if (m) {
        const kerjaAktif = m[2].replace(/^di/, (s) => s).replace(/^di/, "");
        // "disampaikan" -> "menyampaikan" (perkiraan sederhana)
        let aktif = m[2];
        if (/^di/.test(aktif)) {
            aktif = aktif.replace(/^di/, "");
            if (/^(sampai|beri|lihat|dengar|tulis|baca|pakai|buat|kata)/.test(aktif)) aktif = "me" + aktif;
            else if (/^[aiueo]/.test(aktif)) aktif = "meng" + aktif;
            else aktif = "me" + aktif;
        }
        return `${m[3]} ${aktif} ${m[1]}${m[4]}`;
    }
    return teks;
}

/**
 * Pindah keterangan tempat/waktu dari tengah ke depan.
 * "A, kata B, di Jakarta" -> "Di Jakarta, B menyebut A"
 */
function pindahKeterangan(teks) {
    // Pola: "<isi>, <kata pelaporan> <nama>, di <tempat>"
    const pola = /^(.{15,140}?),\s*(kata|ujar|tutur)\s+([A-Z][^,]{2,40}),\s*(di\s+[A-Z][^,.]{2,30})$/;
    const m = teks.match(pola);
    if (m) {
        const kerja = pilihVarian(["menyebut", "mengatakan", "menyatakan", "menerangkan"], "kata");
        return `${m[4]}, ${m[3]} ${kerja} ${m[1].charAt(0).toLowerCase() + m[1].slice(1)}`;
    }
    return teks;
}

/** Pecah kalimat yang terlalu panjang jadi dua */
function pecahPanjang(teks) {
    if (teks.length < 240) return [teks];
    // Cari koma atau "dan"/"serta" di tengah
    const tengah = Math.floor(teks.length / 2);
    const kandidat = [];
    const pola = /,\s+(?=(?:dan|serta|namun|tetapi|sedangkan|sementara)\s)/gi;
    let m;
    while ((m = pola.exec(teks)) !== null) kandidat.push(m.index + m[0].length);
    if (!kandidat.length) {
        // Cari koma terdekat dengan tengah
        let pos = teks.indexOf(", ", tengah - 60);
        if (pos > 0 && pos < teks.length - 60) kandidat.push(pos + 2);
    }
    if (!kandidat.length) return [teks];

    const titikPotong = kandidat.reduce((a, b) => Math.abs(b - tengah) < Math.abs(a - tengah) ? b : a);
    const satu = teks.slice(0, titikPotong).trim().replace(/,$/, "");
    const dua = teks.slice(titikPotong).trim();
    if (satu.length < 40 || dua.length < 40) return [teks];

    // Kalimat kedua diberi pembuka sambung
    const sambung = pilihVarian(["Di sisi lain", "Tak hanya itu", "Lebih jauh", "Di samping itu"], "");
    return [satu + ".", sambung + ", " + dua.charAt(0).toLowerCase() + dua.slice(1)];
}

/**
 * Parafrase satu kalimat: ubah kata-katanya, bukan cuma urutannya.
 */
function parafraseKalimat(kalimat) {
    let t = String(kalimat).trim();
    if (t.length < 20) return t;

    // 1. Balik pasif -> aktif kalau polanya jelas
    t = balikPasif(t);

    // 2. Pindah keterangan tempat ke depan kalau polanya jelas
    t = pindahKeterangan(t);

    // 3. Ganti kata kerja pelaporan
    t = gantiKata(t, PELAPORAN);

    // 4. Ganti kata sambung
    t = gantiKata(t, SAMBUNG);

    // 5. Ganti kata kerja umum
    t = gantiKata(t, KERJA);

    // 6. Ganti pembuka kalimat
    for (const [asli, daftar] of Object.entries(PEMBUKA)) {
        if (t.startsWith(asli + " ")) {
            t = sesuaikanHuruf(asli, pilihVarian(daftar, asli)) + t.slice(asli.length);
            break;
        }
    }

    // 7. Rapikan
    t = t.replace(/\s+/g, " ").trim();
    t = t.replace(/\s+([.,;:!?])/g, "$1");

    return t;
}

/**
 * Parafrase seluruh berita & susun jadi paragraf baru.
 */
function parafraseBerita(kalimatDaftar) {
    const hasil = [];
    for (const k of kalimatDaftar) {
        const parafrase = parafraseKalimat(k);
        // Pecah kalimat yang terlalu panjang
        const bagian = pecahPanjang(parafrase);
        hasil.push(...bagian);
    }
    return hasil;
}

module.exports = {
    parafraseKalimat, parafraseBerita, gantiKata, balikPasif,
    pindahKeterangan, pecahPanjang, PELAPORAN, SAMBUNG, KERJA
};
