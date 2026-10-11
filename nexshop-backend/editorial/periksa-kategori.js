/*
  PERIKSA SEBARAN KATEGORI BERITA
  ═══════════════════════════════════════════════════════════════════════

  KENAPA
    Ditemukan berita "Setahun Gencatan Senjata, Israel Kuasai 63 Persen
    Wilayah Gaza" berkategori "Teknologi". Kategori yang salah merusak
    kredibilitas portal berita: pembaca melihat berita dunia di bagian
    teknologi.

  CARA KERJA
    Membaca semua kategori yang tersimpan, menghitung jumlahnya, lalu
    menandai berita yang kategorinya tidak cocok dengan isi judulnya.

  PEMAKAIAN
    node periksa-kategori.js
*/

const L = require("./lib-berita.js");

// Kata kunci yang menandakan sebuah berita BUKAN tentang teknologi
const PENANDA = [
    { pola: /gaza|israel|palestina|gencatan senjata|perang|ukraina|rusia|iran|hamas/i, seharusnya: "Internasional" },
    { pola: /ihsg|saham|bursa|indeks|obligasi|rupiah|bank|inflasi|ekonomi|investor/i, seharusnya: "Ekonomi" },
    { pola: /timnas|liga|sepak bola|sepakbola|piala|bola voli|bulu tangkis|badminton|motogp|f1|formula/i, seharusnya: "Olahraga" },
    { pola: /mlbb|mobile legends|mpl|rrq|onic|evos|bigetron|esports|esport|turnamen|juara|hero|rank/i, seharusnya: "Esports" },
    { pola: /presiden|menteri|pemerintah|dpr|kebijakan|prabowo|politik|pemilu|partai/i, seharusnya: "Nasional" },
    { pola: /film|musik|artis|selebgram|konser|drakor|anime|hiburan|sinetron/i, seharusnya: "Hiburan" },
    { pola: /kesehatan|virus|penyakit|dokter|rumah sakit|vaksin|gizi|obat/i, seharusnya: "Kesehatan" }
];

(async () => {
    console.log(`\n  ═══ SEBARAN KATEGORI ═══\n`);

    const sb = L.db();
    const { data, error } = await sb
        .from("news_articles")
        .select("id, title, category")
        .eq("status", "published");

    if (error) { console.log("  ❌ " + error.message); return; }

    // Hitung sebaran
    const hitung = {};
    (data || []).forEach((x) => {
        const k = x.category || "(kosong)";
        hitung[k] = (hitung[k] || 0) + 1;
    });

    console.log("  ── jumlah per kategori ──");
    Object.entries(hitung)
        .sort((a, b) => b[1] - a[1])
        .forEach(([k, v]) => console.log(`    ${String(v).padStart(4)}  ${k}`));

    // Cari yang kategorinya tidak cocok
    const meleset = [];
    for (const x of data || []) {
        for (const p of PENANDA) {
            if (p.pola.test(x.title || "") && x.category !== p.seharusnya) {
                meleset.push({ id: x.id, judul: x.title, sekarang: x.category, seharusnya: p.seharusnya });
                break;
            }
        }
    }

    console.log(`\n  ── kategori tidak cocok dengan judul: ${meleset.length} ──`);
    meleset.slice(0, 30).forEach((m) => {
        console.log(`    [${m.id}] ${String(m.judul).slice(0, 58)}`);
        console.log(`         sekarang: ${m.sekarang}  ->  seharusnya: ${m.seharusnya}`);
    });
    if (meleset.length > 30) console.log(`    ... dan ${meleset.length - 30} lagi`);

    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
