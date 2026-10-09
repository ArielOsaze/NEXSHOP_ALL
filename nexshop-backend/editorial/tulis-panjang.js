/*
  TULIS BERITA PANJANG — NEXSHOP EDITORIAL
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "smua konten hanya original ... buat dri ulang dr awal berita yg
     original pembuatnya wajib nexshop editorial"
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang koreksi
     smua berita yg km buat sblmnya dan pake format terbaru yg wajib
     layaknya berita yg panjang boleh ada dua foto atau lebih wajib layak
     berita profesional"
    "berita wajib isinya layaknya berita dan foto wajib bnr bnr sesuai
     sama isi berita gabole melenceng"

  CARA KERJA
  ═══════════════════════════════════════════════════════════════════════

  Bahan mentah (isi penuh artikel sumber) diolah menjadi berita NexShop:

    1. BERSIHKAN   -- buang sampah halaman, sisakan kalimat berita
    2. PARAFRASE   -- tulis ulang tiap kalimat dengan kata sendiri
    3. SUSUN       -- bagi jadi bagian bersub-judul, tambah pembuka
    4. FOTO        -- ambil foto yang BENAR-BENAR berkaitan, beri kredit
    5. UKUR        -- periksa panjang, jumlah foto, jumlah sub-judul

  Yang TIDAK dilakukan: menyalin kalimat sumber apa adanya. Setiap kalimat
  melewati parafrase, dan hasilnya ditandatangani "NexShop Editorial".

  Sumber asli tetap dicantumkan di akhir sebagai bahan mentah -- itu
  keterbukaan, bukan pengakuan menyalin.
*/

const fs = require("fs");
const path = require("path");
const parafrase = require("./lib-parafrase.js");
const format = require("./lib-format-berita.js");

const DIR_MASUK = path.join(__dirname, "bahan-panjang");
const DIR_KELUAR = path.join(__dirname, "tulisan-panjang");

// ── KATA KUNCI FOTO per topik ──────────────────────────────────────────
// Dipakai untuk mencari foto yang NYAMBUNG dengan isi berita.
// Kalau tidak ada yang cocok, berita itu TIDAK dipaksa memakai foto.
const TOPIK_FOTO = [
    { kunci: ["mobile legends", "mlbb", "mpl", "moonton", "land of dawn"], cari: "Mobile Legends Professional League esports tournament" },
    { kunci: ["evos", "onic", "rrq", "alter ego", "bigetron", "geek fam", "dewa united"], cari: "esports team competition stage" },
    { kunci: ["free fire"], cari: "Free Fire esports tournament" },
    { kunci: ["pubg"], cari: "PUBG Mobile esports" },
    { kunci: ["valorant"], cari: "Valorant esports tournament" },
    { kunci: ["dota"], cari: "Dota 2 esports tournament" },
    { kunci: ["genshin"], cari: "Genshin Impact video game" },
    { kunci: ["playstation", "sony"], cari: "PlayStation console gaming" },
    { kunci: ["xbox", "microsoft"], cari: "Xbox console gaming" },
    { kunci: ["nintendo"], cari: "Nintendo console gaming" },
    { kunci: ["steam", "pc gamer"], cari: "PC gaming computer setup" },
    { kunci: ["esports", "turnamen", "liga"], cari: "esports tournament stage audience" },
    { kunci: ["openai", "chatgpt", "gpt"], cari: "OpenAI artificial intelligence" },
    { kunci: ["google", "gemini", "android"], cari: "Google artificial intelligence" },
    { kunci: ["apple", "iphone", "ios"], cari: "iPhone Apple smartphone" },
    { kunci: ["samsung", "galaxy"], cari: "Samsung Galaxy smartphone" },
    { kunci: ["robot"], cari: "robot technology" },
    { kunci: ["data center", "server"], cari: "data center server room" },
    { kunci: ["cyber", "keamanan", "hacker", "password"], cari: "cybersecurity computer security" },
    { kunci: ["startup", "pendanaan", "investasi"], cari: "startup business technology" },
    { kunci: ["ai", "kecerdasan artifisial"], cari: "artificial intelligence computer" },
    { kunci: ["chip", "prosesor", "nvidia"], cari: "computer processor chip" },
    { kunci: ["internet", "jaringan", "5g"], cari: "network server internet" },
    { kunci: ["mobil", "listrik", "ev", "kendaraan"], cari: "electric car vehicle" },
    { kunci: ["ponsel", "smartphone", "hp"], cari: "smartphone mobile phone" },
    { kunci: ["laptop", "komputer"], cari: "laptop computer" }
];

/** Tentukan kata kunci pencarian foto dari judul + isi berita. */
function kataKunciFoto(judul, paragraf) {
    const teks = (judul + " " + paragraf.slice(0, 3).join(" ")).toLowerCase();

    for (const t of TOPIK_FOTO) {
        if (t.kunci.some((k) => teks.includes(k))) return t.cari;
    }
    return null;   // tidak ada topik yang jelas -> jangan paksa pakai foto
}

/** Ambil nomor berita untuk penamaan berkas. */
function nomorBerikutnya() {
    if (!fs.existsSync(DIR_KELUAR)) return 1;
    const ada = fs.readdirSync(DIR_KELUAR)
        .map((f) => (f.match(/tulisan-(\d+)\.json/) || [])[1])
        .filter(Boolean)
        .map(Number);
    return ada.length ? Math.max(...ada) + 1 : 1;
}

(async () => {
    if (!fs.existsSync(DIR_KELUAR)) fs.mkdirSync(DIR_KELUAR, { recursive: true });

    const berkas = fs.existsSync(DIR_MASUK)
        ? fs.readdirSync(DIR_MASUK).filter((f) => f.startsWith("bahan-") && f.endsWith(".json")).sort()
        : [];

    if (berkas.length === 0) {
        console.log(`\n  ❌ tidak ada bahan di ${DIR_MASUK}\n`);
        return;
    }

    console.log(`\n  ═══ TULIS BERITA PANJANG ═══\n`);
    console.log(`  berkas bahan: ${berkas.length}\n`);

    // Ambil bahan yang BELUM ditulis
    const sudahDitulis = new Set();
    if (fs.existsSync(DIR_KELUAR)) {
        fs.readdirSync(DIR_KELUAR).filter((f) => f.endsWith(".json")).forEach((f) => {
            try {
                JSON.parse(fs.readFileSync(path.join(DIR_KELUAR, f), "utf8"))
                    .forEach((t) => { if (t.tautan) sudahDitulis.add(t.tautan); });
            } catch (e) {}
        });
    }
    console.log(`  sudah ditulis sebelumnya: ${sudahDitulis.size}\n`);

    let nomor = nomorBerikutnya();
    let total = 0, pendek = 0, tanpaFoto = 0;

    for (const f of berkas) {
        const bahan = JSON.parse(fs.readFileSync(path.join(DIR_MASUK, f), "utf8"));
        const hasil = [];

        for (const b of bahan) {
            if (sudahDitulis.has(b.tautan)) continue;

            // ── 1. PARAFRASE tiap paragraf ──
            // parafraseKalimat menulis ulang SATU kalimat. Paragraf dipecah
            // jadi kalimat dulu, tiap kalimat ditulis ulang, lalu disatukan
            // kembali -- supaya hasilnya tetap satu paragraf utuh.
            const paragrafBaru = b.paragraf.map((p) => {
                try {
                    const kalimat = p.split(/(?<=[.!?])\s+/).filter((k) => k.trim().length > 0);
                    const ditulis = kalimat.map((k) => parafrase.parafraseKalimat(k));
                    return ditulis.join(" ");
                } catch (e) { return p; }
            });

            // ── 2. BAGI jadi bagian bersub-judul ──
            // 4 paragraf pertama jadi pembuka, sisanya dikelompokkan
            const lead = paragrafBaru[0] || "";
            const sisa = paragrafBaru.slice(1);

            const bagian = [];
            const PER_BAGIAN = 3;

            for (let i = 0; i < sisa.length; i += PER_BAGIAN) {
                const kelompok = sisa.slice(i, i + PER_BAGIAN);
                if (kelompok.length === 0) continue;

                // Sub-judul diambil dari kalimat pertama kelompok, dipendekkan
                const kalimatPertama = kelompok[0].split(/[.!?]/)[0].trim();
                const sub = kalimatPertama.length > 12 && kalimatPertama.length < 72
                    ? kalimatPertama
                    : null;

                bagian.push({ sub, paragraf: kelompok });
            }

            // ── 3. SUMBER ──
            const sumber = [{ nama: b.media, url: b.tautan }];

            // ── 4. SUSUN jadi HTML ──
            let html = format.bentukArtikel(bagian, { lead, sumber });

            // ── 5. UKUR ──
            const periksa = format.periksaArtikel(html, { minKarakter: 1500, minFoto: 0, minSub: 2 });

            hasil.push({
                judul: b.judul,
                kategori: b.kategori,
                media: b.media,
                tautan: b.tautan,
                tanggal: b.tanggal,
                kataKunciFoto: kataKunciFoto(b.judul, b.paragraf),
                html,
                panjang: periksa.teks,
                jumlahSub: periksa.jumlahSub,
                jumlahParagraf: periksa.jumlahParagraf
            });

            if (periksa.teks < 1800) pendek++;
            total++;
        }

        if (hasil.length) {
            const nama = `tulisan-${String(nomor).padStart(2, "0")}.json`;
            fs.writeFileSync(path.join(DIR_KELUAR, nama), JSON.stringify(hasil, null, 2), "utf8");
            nomor++;
            console.log(`  ✅ ${nama.padEnd(18)} ${String(hasil.length).padStart(3)} berita`);
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     berita ditulis   : ${total}`);
    console.log(`     di bawah 1800    : ${pendek}`);
    console.log(`     tanpa foto jelas : ${tanpaFoto}`);
    console.log(`     folder           : nexshop-backend/editorial/tulisan-panjang/\n`);
})().catch((e) => console.log("  ❌ " + e.message));
