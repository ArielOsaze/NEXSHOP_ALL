/*
  KLASIFIKASI ULANG KATEGORI BERITA
  ═══════════════════════════════════════════════════════════════════════

  MASALAH YANG DIPERBAIKI
    Portal berita punya 466 berita tapi hanya 3 kategori: Esports (213),
    Teknologi (212), Gaming (41). Akibatnya banyak berita salah kamar:
      - "Setahun Gencatan Senjata, Israel Kuasai 63 Persen Wilayah Gaza"
        masuk kategori Teknologi
      - "IHSG Ditutup Naik 1,04%" masuk kategori Teknologi
      - "Ranking FIFA Terbaru: Timnas Indonesia Meroket" masuk Esports
      - "Bagnaia Ngamuk ke Toprak" (MotoGP) masuk Esports
    Portal berita sungguhan tidak menaruh berita perang di bagian
    teknologi. Kategori yang salah merusak kredibilitas.

  CARA KERJA
    Menilai setiap berita dari JUDUL + 400 huruf pertama ISI, memakai
    daftar kata kunci berurutan. Kategori pertama yang cocok dipakai.
    Urutan sengaja begini: yang paling khusus dulu (Esports/Gaming),
    lalu topik besar (Olahraga, Ekonomi, Internasional, Nasional,
    Hiburan, Kesehatan), dan Teknologi paling belakang karena kata
    "digital", "aplikasi", "internet" sering muncul di berita apa saja.

  MODE
    node klasifikasi-ulang.js            -> hanya MENAMPILKAN usulan
    node klasifikasi-ulang.js terapkan   -> menyimpan ke basis data

  CATATAN
    Kategori lama hanya diganti kalau hasil baru BERBEDA dan tidak
    kosong. Berita yang sudah benar tidak disentuh.
*/

const L = require("./lib-berita.js");

// ── Daftar kata kunci, urut dari paling khusus ke paling umum ──
const ATURAN = [
    // 1. Esports — HANYA nama/token yang memang khas esports.
    //    Kata umum seperti "juara", "final", "liga", "hero" sengaja TIDAK
    //    dipakai di sini karena juga muncul di berita sepak bola; kata itu
    //    ada di aturan Olahraga di bawah.
    { cat: "Esports", pola: /\b(mlbb|mobile legends|mpl id|mpl sg|mpl|rrq|onic|evos|bigetron|alter ego|geek fam|rebirth|team liquid|tlid|fnatic|navi|tods|dewa united|aero wolf|jungler|midlaner|gold laner|roamer|esports|esport|m5|m6|pmwc|pmsl|pmpl|msc|scrim|land of dawn|rank mythic|mythic|hero mlbb|hero baru|patch note mlbb)\b/i },

    // 2. Gaming — game selain MLBB, konsol, rilis
    { cat: "Gaming", pola: /\b(video game|gameplay|steam|playstation|ps5|xbox|nintendo|switch|valorant|pubg|free fire|ffws|genshin|honkai|dota|csgo|cs2|efootball|rilis game|demo game|early access|review game|konsol|gim)\b/i },

    // 3. Olahraga — sepak bola, motogp, bulu tangkis, dll
    { cat: "Olahraga", pola: /\b(timnas|sepak ?bola|liga 1|liga 2|liga inggris|premier league|la liga|serie a|bundesliga|liga champions|persija|persib|psis|persiraja|arema|bali united|pssi|motogp|f1|formula 1|bagnaia|toprak|marquez|verstappen|hamilton|badminton|bulu tangkis|pbsi|thomas cup|uber cup|all england|atlet|olimpiade|asian games|sea games|renang|basket|nba|voli|tinju|mma|ufc|matchday|piala dunia|world cup|pramusim|transfer pemain|pelatih|herdman|klub|match fixing|skor akhir|papan klasemen|kualifikasi piala)\b/i },

    // 4. Ekonomi — pasar, saham, bank
    { cat: "Ekonomi", pola: /\b(ihsg|saham|bursa|indeks harga|obligasi|sukuk|rupiah|kurs|bank|bri|bca|bni|mandiri|inflasi|deflasi|suku bunga|investor|investasi|ekonomi|keuangan|pajak|apbn|apbd|pdb|gdp|ekspor|impor|perdagangan|umkm|fintech|pinjaman|crypto|bitcoin|emas|harga minyak|komoditas|crossing|emiten|ipo|dividen|reksadana|byan|jarr|pgun|haji isam)\b/i },

    // 5. Internasional — luar negeri, konflik
    { cat: "Internasional", pola: /\b(gaza|israel|palestina|gencatan senjata|hamas|iran|irak|suriah|libanon|yaman|ukraina|rusia|putin|zelensky|trump|biden|amerika serikat|as |tiongkok|china|taiwan|korea|jepang|india|eropa|uni eropa|nato|pbb|asean|laos|thailand|malaysia|singapura|vietnam|filipina|afrika|brazil|argentina|meksiko|kanada|australia|inggris|prancis|jerman|perang|konflik|serangan|bom|teroris|nobel|pemilu amerika|gedung putih|kremlin)\b/i },

    // 6. Nasional — politik, pemerintahan
    { cat: "Nasional", pola: /\b(presiden|wakil presiden|prabowo|jokowi|menteri|kementerian|dpr|mpr|dpd|pemerintah|pemda|gubernur|bupati|walikota|politik|partai|pemilu|pilpres|pilkada|kebijakan|peraturan|undang-undang|uu |ham|korupsi|kpk|polisi|polri|tni|mahkamah|mk |hukum|demo|unjuk rasa|aparat|kementerian|kemendikbud|kominfo|komdigi)\b/i },

    // 7. Hiburan — film, musik, selebriti
    { cat: "Hiburan", pola: /\b(film|bioskop|box office|musik|band|penyanyi|konser|album|lagu|artis|selebgram|selebriti|drakor|drama korea|anime|manga|cosplay|festival|ajang|penghargaan|award|netflix|disney|hiburan|sinetron|aktor|aktris|sutradara|youtuber|influencer)\b/i },

    // 8. Kesehatan — medis, obat
    { cat: "Kesehatan", pola: /\b(kesehatan|virus|penyakit|dokter|rumah sakit|vaksin|imunisasi|gizi|obat|farmasi|kanker|diabetes|jantung|stroke|wabah|pandemi|flu|demam|optogenetika|nobel kedokteran|klinik|puskesmas|bpjs)\b/i },

    // 9. Teknologi — paling belakang
    { cat: "Teknologi", pola: /\b(teknologi|digital|aplikasi|internet|komputer|laptop|smartphone|ponsel|gadget|ai |kecerdasan buatan|robot|chip|semikonduktor|data center|cloud|software|aplikasi|startup|platform|sistem|jaringan|5g|6g|satelit|samsung|apple|iphone|xiaomi|oppo|vivo|realme|google|microsoft|meta|openai|chatgpt|gemini|by ?d|mobil listrik|ev |kendaraan listrik|energi terbarukan|panel surya)\b/i }
];

// Kata yang menandakan berita teknologi murni meski ada kata lain
const TEKNOLOGI_KUAT = /\b(teknologi|kecerdasan buatan|artificial intelligence|ai |robot|chip|semikonduktor|data center|cloud|software|startup|aplikasi|platform digital|smartphone|gadget|laptop|samsung|apple|google|microsoft|openai|by ?d|mobil listrik|kendaraan listrik|panel surya|energi terbarukan)\b/i;

function klasifikasi(judul, isi) {
    // Buang tag HTML dulu, ambil 500 huruf pertama
    const teksIsi = String(isi || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").slice(0, 500);
    const teks = `${judul || ""} ${teksIsi}`;

    for (const a of ATURAN) {
        if (a.pola.test(teks)) return a.cat;
    }
    return "Teknologi"; // jaring pengaman terakhir
}

(async () => {
    const terapkan = process.argv[2] === "terapkan";

    console.log(`\n  ═══ KLASIFIKASI ULANG KATEGORI ═══`);
    console.log(`  mode: ${terapkan ? "TERAPKAN (menyimpan)" : "PRATINJAU (tidak menyimpan)"}\n`);

    const sb = L.db();
    const { data, error } = await sb
        .from("news_articles")
        .select("id, title, category, content")
        .eq("status", "published")
        .order("id", { ascending: true });

    if (error) { console.log("  ❌ " + error.message); return; }

    const usulan = [];
    for (const x of data || []) {
        const baru = klasifikasi(x.title, x.content);
        if (baru && baru !== x.category) {
            usulan.push({ id: x.id, judul: x.title, lama: x.category, baru });
        }
    }

    console.log(`  total berita   : ${(data || []).length}`);
    console.log(`  perlu diubah   : ${usulan.length}`);
    console.log("");

    // Ringkasan perpindahan
    const pindah = {};
    usulan.forEach((u) => {
        const k = `${u.lama} -> ${u.baru}`;
        pindah[k] = (pindah[k] || 0) + 1;
    });
    console.log("  ── perpindahan ──");
    Object.entries(pindah).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => console.log(`    ${String(v).padStart(4)}  ${k}`));

    console.log("\n  ── contoh 18 pertama ──");
    usulan.slice(0, 18).forEach((u) => {
        console.log(`    [${u.id}] ${String(u.judul).slice(0, 56)}`);
        console.log(`         ${u.lama} -> ${u.baru}`);
    });

    if (!terapkan) {
        console.log("\n  (pratinjau saja — jalankan dengan argumen 'terapkan' untuk menyimpan)\n");
        return;
    }

    // Terapkan satu per satu, pakai daftar ID eksplisit (bukan pola luas)
    let berhasil = 0, gagal = 0;
    for (const u of usulan) {
        const { error: e } = await sb.from("news_articles").update({ category: u.baru }).eq("id", u.id);
        if (e) { gagal++; console.log(`    ❌ [${u.id}] ${e.message}`); }
        else berhasil++;
    }
    console.log(`\n  ✅ selesai: ${berhasil} berhasil, ${gagal} gagal\n`);
})().catch((e) => console.log("  ❌ " + e.message));
