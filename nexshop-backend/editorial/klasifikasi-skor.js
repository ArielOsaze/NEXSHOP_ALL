/*
  KLASIFIKASI ULANG KATEGORI BERITA (versi skor)
  ═══════════════════════════════════════════════════════════════════════

  MASALAH YANG DIPERBAIKI
    Portal berita punya 466 berita tapi hanya 3 kategori: Esports (213),
    Teknologi (212), Gaming (41). Akibatnya banyak berita salah kamar:
      - "Setahun Gencatan Senjata, Israel Kuasai 63 Persen Gaza" -> Teknologi
      - "IHSG Ditutup Naik 1,04%" -> Teknologi
      - "Ranking FIFA: Timnas Indonesia Meroket" -> Esports
      - "Mourinho Dinilai Tak Mampu Redam Ego Pemain Madrid" -> Esports

  CARA KERJA
    Versi pertama memakai "aturan pertama yang cocok" dan hasilnya buruk:
    berita AI jadi "Internasional" hanya karena isinya menyebut Amerika.
    Versi ini memakai SKOR BERBOBOT dan hanya menilai JUDUL:

      - kata sangat khas (mlbb, ihsg, motogp)      -> bobot 10
      - kata khas (timnas, saham, film)            -> bobot  6
      - kata umum / nama negara (korea, amerika)   -> bobot  3
      - kata teknologi umum (ai, digital, aplikasi)-> bobot  2

    Kategori dengan skor tertinggi menang. Kalau semua nol, kategori
    lama dipertahankan (tidak ada yang diubah).

  MODE
    node klasifikasi-skor.js            -> hanya MENAMPILKAN usulan
    node klasifikasi-skor.js terapkan   -> menyimpan ke basis data
*/

const L = require("./lib-berita.js");

// ── Kamus: kategori -> daftar [pola, bobot] ──
const KAMUS = {
    "Esports": [
        [/\b(mlbb|mobile legends|mpl id|mpl sg|mpl|rrq|onic|evos|bigetron|alter ego|geek fam|team liquid|tlid|fnatic|navi|tods|dewa united|aero wolf|pmsl|pmpl|pmwc|land of dawn|jungler|midlaner|gold laner|roamer)\b/i, 10],
        // M5/M6/MSC sengaja TIDAK berdiri sendiri: "BYD M6" adalah mobil,
        // bukan turnamen. Harus ada penanda esports di sebelahnya.
        [/\b((m5|m6|msc)\s+(world|mlbb|mobile legends)|mlbb\s+(m5|m6|msc)|esports|esport|turnamen ml|liga ml|hero baru|hero mlbb|patch ml)\b/i, 6]
    ],
    "Gaming": [
        [/\b(valorant|pubg|free fire|ffws|genshin|honkai|dota|cs2|csgo|efootball|playstation|ps5|xbox|nintendo|steam)\b/i, 10],
        [/\b(gameplay|video game|rilis game|review game|konsol|gim)\b/i, 6]
    ],
    "Olahraga": [
        [/\b(timnas|pssi|motogp|bagnaia|toprak|marquez|verstappen|badminton|bulu tangkis|pbsi|thomas cup|uber cup|all england|persija|persib|psis|persiraja|arema|bali united|match fixing|fifa|afc|asean cup|asian games|asian para games|koi)\b/i, 10],
        [/\b(sepak ?bola|liga 1|liga 2|premier league|la liga|serie a|bundesliga|liga champions|f1|formula 1|olimpiade|sea games|nba|ufc|pelatih|transfer pemain|piala dunia|world cup|pramusim|klub|papan klasemen|kualifikasi piala|youth olympic|pemain)\b/i, 4]
    ],
    "Ekonomi": [
        [/\b(ihsg|saham|bursa|obligasi|sukuk|rupiah|inflasi|deflasi|suku bunga|apbn|apbd|emiten|dividen|reksadana|ipo|crossing|haji isam)\b/i, 10],
        [/\b(bank|bri|bca|bni|mandiri|investor|investasi|ekonomi|keuangan|pajak|ekspor|impor|umkm|fintech|crypto|bitcoin|komoditas|perdagangan)\b/i, 6]
    ],
    "Internasional": [
        [/\b(gaza|israel|palestina|gencatan senjata|hamas|iran|irak|suriah|libanon|ukraina|rusia|putin|zelensky|nato|pbb|perang|konflik bersenjata|serangan udara|teroris|genosida)\b/i, 10],
        [/\b(trump|biden|amerika serikat|tiongkok|taiwan|korea utara|korea selatan|jepang|india|uni eropa|asean|laos|thailand|malaysia|singapura|vietnam|filipina|brazil|argentina|meksiko|kanada|australia|prancis|jerman|belgia|pemilu amerika|gedung putih|kremlin)\b/i, 2]
    ],
    "Nasional": [
        [/\b(presiden|wakil presiden|prabowo|jokowi|menteri|kementerian|dpr|mpr|dpd|pemda|gubernur|bupati|walikota|pilkada|pilpres|pemilu|kpk|polri|tni|mahkamah konstitusi|undang-undang|korupsi|demo|unjuk rasa|komdigi|kominfo)\b/i, 8]
    ],
    "Hiburan": [
        [/\b(film|bioskop|box office|musik|band|penyanyi|konser|album|lagu|artis|selebgram|selebriti|drakor|drama korea|anime|cosplay|sinetron|aktor|aktris|sutradara|youtuber|influencer|mukbang|viral)\b/i, 8],
        [/\b(netflix|disney|festival|penghargaan|award)\b/i, 4]
    ],
    "Kesehatan": [
        [/\b(kesehatan|virus|penyakit|dokter|rumah sakit|vaksin|imunisasi|gizi|farmasi|kanker|diabetes|jantung|stroke|wabah|pandemi|optogenetika|nobel kedokteran|puskesmas|bpjs)\b/i, 8]
    ],
    "Teknologi": [
        [/\b(kecerdasan buatan|artificial intelligence|semikonduktor|data center|cloud|software|smartphone|iphone|gadget|laptop|samsung|apple|google|microsoft|openai|chatgpt|gemini|mobil listrik|kendaraan listrik|panel surya|energi terbarukan|satelit|5g|6g)\b/i, 6],
        [/\b(teknologi|digital|aplikasi|internet|komputer|ponsel|platform|startup|jaringan|ai|robot|ilmuwan|nobel kimia|nobel fisika|riset molekul)\b/i, 3]
    ]
};

function nilaiKategori(judul) {
    const hasil = {};
    for (const [kat, daftar] of Object.entries(KAMUS)) {
        let skor = 0;
        for (const [pola, bobot] of daftar) {
            if (pola.test(judul)) skor += bobot;
        }
        if (skor > 0) hasil[kat] = skor;
    }
    return hasil;
}

function klasifikasi(judul, kategoriLama) {
    const skor = nilaiKategori(String(judul || ""));
    const urut = Object.entries(skor).sort((a, b) => b[1] - a[1]);

    if (!urut.length) return null; // tidak ada sinyal -> jangan ubah

    const [teratas, nilaiTeratas] = urut[0];
    const nilaiKedua = urut[1] ? urut[1][1] : 0;

    // Kalau dua kategori skornya sama, jangan menebak -> pertahankan lama
    if (nilaiKedua === nilaiTeratas) return null;

    return teratas;
}

(async () => {
    const terapkan = process.argv[2] === "terapkan";

    console.log(`\n  ═══ KLASIFIKASI ULANG KATEGORI (skor) ═══`);
    console.log(`  mode: ${terapkan ? "TERAPKAN (menyimpan)" : "PRATINJAU (tidak menyimpan)"}\n`);

    const sb = L.db();
    const { data, error } = await sb
        .from("news_articles")
        .select("id, title, category")
        .eq("status", "published")
        .order("id", { ascending: true });

    if (error) { console.log("  ❌ " + error.message); return; }

    const usulan = [];
    let dilewati = 0;
    for (const x of data || []) {
        const baru = klasifikasi(x.title, x.category);
        if (baru === null) { dilewati++; continue; }
        if (baru !== x.category) {
            usulan.push({ id: x.id, judul: x.title, lama: x.category, baru });
        }
    }

    console.log(`  total berita     : ${(data || []).length}`);
    console.log(`  perlu diubah     : ${usulan.length}`);
    console.log(`  dibiarkan (ragu) : ${dilewati}`);
    console.log("");

    const pindah = {};
    usulan.forEach((u) => {
        const k = `${u.lama} -> ${u.baru}`;
        pindah[k] = (pindah[k] || 0) + 1;
    });
    console.log("  ── perpindahan ──");
    Object.entries(pindah).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => console.log(`    ${String(v).padStart(4)}  ${k}`));

    // Sebaran akhir
    const akhir = {};
    for (const x of data || []) {
        const baru = klasifikasi(x.title, x.category) || x.category || "(kosong)";
        akhir[baru] = (akhir[baru] || 0) + 1;
    }
    console.log("\n  ── sebaran SETELAH perubahan ──");
    Object.entries(akhir).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => console.log(`    ${String(v).padStart(4)}  ${k}`));

    console.log("\n  ── contoh 20 pertama ──");
    usulan.slice(0, 20).forEach((u) => {
        console.log(`    [${u.id}] ${String(u.judul).slice(0, 58)}`);
        console.log(`         ${u.lama} -> ${u.baru}`);
    });

    if (!terapkan) {
        console.log("\n  (pratinjau saja — jalankan dengan argumen 'terapkan' untuk menyimpan)\n");
        return;
    }

    let berhasil = 0, gagal = 0;
    for (const u of usulan) {
        const { error: e } = await sb.from("news_articles").update({ category: u.baru }).eq("id", u.id);
        if (e) { gagal++; console.log(`    ❌ [${u.id}] ${e.message}`); }
        else berhasil++;
    }
    console.log(`\n  ✅ selesai: ${berhasil} berhasil, ${gagal} gagal\n`);
})().catch((e) => console.log("  ❌ " + e.message));
