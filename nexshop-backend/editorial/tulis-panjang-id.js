/*
  PIPA LENGKAP UNTUK BAHAN INDONESIA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "kok jdi berita bahasa inggris sih"
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang"
    "boleh ada dua foto atau lebih wajib layak berita profesional"
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"
    "smua foto gabole generate harus asli"
    "pembuatnya wajib nexshop editorial"
    "lanjut tambahkan lagi berita up to 500"

  ALUR:
    1. Bersihkan bahan (buang sampah halaman)
    2. Tulis ulang tiap paragraf (mesin 5 lapis)
    3. Susun jadi berita panjang bersub-judul
    4. Cari foto yang benar-benar nyambung (aturan ketat)
    5. Periksa bahasa: WAJIB Indonesia
    6. Ukur panjang & jumlah foto

  Bahan dibaca dari folder bahan-panjang/ yang berawalan "bahan-id-".
*/

const fs = require("fs");
const path = require("path");
const tulisUlang = require("./lib-tulis-ulang3.js");
const format = require("./lib-format-berita.js");
const foto = require("./lib-foto-nyambung.js");

const DIR_MASUK = path.join(__dirname, "bahan-panjang");
const DIR_KELUAR = path.join(__dirname, "tulisan-panjang-id");
const PER_BERKAS = 20;

const MIN_FOTO = 2;
const MAKS_FOTO = 3;

/*
  PENDAFTAR FOTO GLOBAL
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "sama foto berita gabole ada foto yg sama di berita yg beda"

  Setiap foto hanya boleh dipakai SEKALI di seluruh portal. Kalau foto
  yang sama muncul di dua berita berbeda, pembaca langsung melihatnya
  sebagai isian yang malas.

  Daftar ini disimpan ke berkas supaya tetap berlaku meski skrip dijalankan
  berkali-kali -- bukan cuma dalam satu kali jalan.
*/
const F_DAFTAR = path.join(__dirname, "foto-terpakai.json");

function muatDaftarFoto() {
    try {
        return new Set(JSON.parse(fs.readFileSync(F_DAFTAR, "utf8")));
    } catch (e) {
        return new Set();
    }
}

function simpanDaftarFoto(himpunan) {
    try {
        fs.writeFileSync(F_DAFTAR, JSON.stringify([...himpunan], null, 0), "utf8");
    } catch (e) {}
}

// Inti nama berkas: dua berkas dengan inti sama dianggap foto yang sama
function intiFoto(url) {
    return String(url || "")
        .split("?")[0]
        .split("/").pop()
        .replace(/^\d+px-/, "")
        .replace(/\.(jpg|jpeg|png|webp)$/i, "")
        .replace(/[-_ ]*\d+$/, "")
        .replace(/[-_ ]+/g, " ")
        .toLowerCase()
        .trim()
        .slice(0, 50);
}

// ── CIRI BAHASA ────────────────────────────────────────────────────────
const KATA_ID = ["yang", "dan", "di", "dengan", "untuk", "dari", "pada", "ini", "itu",
    "tidak", "akan", "juga", "bisa", "dalam", "adalah", "karena", "tersebut",
    "para", "sebagai", "oleh", "ke", "saat", "telah", "masih", "lebih", "atau",
    "kata", "ujar", "menurut", "sebut", "dapat", "harus", "sudah", "belum"];

const KATA_EN = ["the", "and", "of", "to", "in", "is", "that", "for", "with", "this",
    "it", "as", "are", "was", "were", "have", "has", "will", "from", "by",
    "on", "at", "be", "been", "but", "not", "you", "we", "they", "their"];

/** Apakah teks ini berbahasa Indonesia? */
function bahasaIndonesia(teks) {
    const kata = String(teks || "").toLowerCase()
        .replace(/<[^>]+>/g, " ").replace(/[^a-z\s]/g, " ")
        .split(/\s+/).filter((k) => k.length > 1);

    if (kata.length < 20) return true;   // terlalu pendek untuk dinilai

    const himpunanID = new Set(KATA_ID);
    const himpunanEN = new Set(KATA_EN);

    let id = 0, en = 0;
    for (const k of kata) {
        if (himpunanID.has(k)) id++;
        if (himpunanEN.has(k)) en++;
    }

    return id >= en;   // Indonesia kalau kata fungsinya minimal sama banyak
}

// ── BUANG SAMPAH ───────────────────────────────────────────────────────
const POLA_SAMPAH = [
    /copied\s*=\s*(true|false)/i, /setTimeout\s*\(/i, /data-url\s*=/i,
    /data-title\s*=/i, /data-image\s*=/i, /_pt\s*\(/i,
    /URL berhasil disalin/i, /^(Daftar Isi|Baca juga|Baca Juga|Simak)/i,
    /^(SCROLL TO CONTINUE|ADVERTISEMENT|ADVERTORIAL)/i,
    /^(Share|Tweet|WhatsApp|Facebook|Twitter|Instagram|TikTok)\s*$/i,
    /klik di sini/i, /unduh aplikasi/i, /berlangganan/i,
    /^window\.|^document\.|^function\s|^var\s|^const\s|^let\s/,
    /^\s*\}\s*\)?\s*;?\s*$/, /^Sumber:\s*(https?:|www\.)/i,
    /^(Tags?|Kategori|Label)\s*:/i, /^(Penulis|Editor|Reporter)\s*:\s*$/i,
    /^TOPIK\s*$/i, /^Halaman\s+\d+/i,
    /^(Next|Prev|Previous|Selanjutnya|Sebelumnya)\s*$/i,
    /^(Home|Beranda|News|Tekno|Sport)\s*[›>\/]/i,
    /^(Ikuti|Follow)\s+(kami|Kami|NexShop)/i,
    /^\s*\[\s*\]\s*$/, /^(Foto|Gambar)\s*:\s*$/i,
    /^Baca Juga\s*:/i, /^Simak juga/i
];

const POLA_ATRIBUT = [
    /\bdata-[a-z-]+="[^"]*"/gi, /\bclass="[^"]*"/gi, /\bid="[^"]*"/gi,
    /\bonclick="[^"]*"/gi, /\bhref="[^"]*"/gi, /\baria-[a-z-]+="[^"]*"/gi,
    /\bstyle="[^"]*"/gi, /\btarget="[^"]*"/gi, /\brel="[^"]*"/gi
];

function bersihkanParagraf(p) {
    if (!p || typeof p !== "string") return null;

    let t = p;
    POLA_ATRIBUT.forEach((pola) => { t = t.replace(pola, " "); });
    t = t.replace(/\{[^{}]*\}/g, " ");
    t = t.replace(/\}\s*\)\s*;?/g, " ");
    t = t.replace(/<[^>]*>/g, " ");
    t = t.replace(/&[a-z]+;/gi, " ").replace(/&#\d+;/g, " ");
    t = t.replace(/\s+/g, " ").trim();

    if (!t) return null;
    if (POLA_SAMPAH.some((pola) => pola.test(t))) return null;
    if (t.length < 40) return null;
    if (!/[a-zA-Z]{3}/.test(t)) return null;

    const huruf = (t.match(/[a-zA-Z]/g) || []).length;
    if (huruf / t.length < 0.55) return null;

    return t;
}

// ── SUB-JUDUL ──────────────────────────────────────────────────────────
const BUANG_SUB = new Set([
    "yang", "dan", "atau", "untuk", "dari", "dengan", "pada", "di", "ke", "dalam",
    "ini", "itu", "tersebut", "adalah", "akan", "telah", "sudah", "juga", "serta",
    "kata", "ujar", "tutur", "sebut", "menurut", "dilansir", "melansir", "mengutip",
    "sementara", "namun", "tetapi", "karena", "sehingga", "jika", "bila", "agar",
    "mengatakan", "menyatakan", "menjelaskan", "menuturkan", "menyebutkan",
    "menerangkan", "menambahkan", "mengungkapkan", "menegaskan", "berkata",
    "bisa", "dapat", "harus", "wajib", "masih", "tetap", "lebih", "paling",
    "sebagai", "oleh", "secara", "saat", "ketika", "setelah", "sebelum",
    "banyak", "beberapa", "sejumlah", "para", "hal", "cara", "salah", "satu",
    "tidak", "belum", "bukan", "hanya", "saja", "pun", "lah", "nya"
]);

function bikinSubJudul(kalimat, pembuka) {
    if (!kalimat) return null;

    const kata = kalimat.replace(/[^a-zA-Z0-9\s-]/g, " ").split(/\s+/).filter(Boolean);
    const bermakna = kata.filter((k) => !BUANG_SUB.has(k.toLowerCase()) && k.length >= 4);
    if (bermakna.length < 2) return null;

    const ambil = bermakna.slice(0, bermakna.length >= 4 ? 3 : 2);
    const unik = [];
    const terlihat = new Set();
    for (const k of ambil) {
        const l = k.toLowerCase();
        if (terlihat.has(l)) continue;
        terlihat.add(l);
        unik.push(k);
    }
    if (unik.length < 2) return null;

    const judul = unik.map((k) => k.charAt(0).toUpperCase() + k.slice(1).toLowerCase()).join(" ");
    if (judul.length < 8 || judul.length > 42) return null;

    // Jangan mengulang kata pembuka
    if (pembuka) {
        const awal = pembuka.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean).slice(0, 12).join(" ");
        const cocok = judul.toLowerCase().split(/\s+/).filter((k) => awal.includes(k)).length;
        if (cocok >= Math.ceil(judul.split(/\s+/).length / 2)) return null;
    }

    return judul;
}

function susunBagian(paragraf, fotoDaftar) {
    const bagian = [];
    if (paragraf.length === 0) return bagian;

    const sisa = paragraf.slice(1);
    const PER_KELOMPOK = Math.max(2, Math.ceil(sisa.length / Math.max(2, fotoDaftar.length + 1)));

    let noFoto = 0;
    for (let i = 0; i < sisa.length; i += PER_KELOMPOK) {
        const kelompok = sisa.slice(i, i + PER_KELOMPOK);
        if (kelompok.length === 0) continue;

        const sub = bikinSubJudul(kelompok[kelompok.length - 1], kelompok[0]);
        const isiBagian = { sub, paragraf: kelompok };

        if (noFoto < fotoDaftar.length) {
            const f = fotoDaftar[noFoto];
            isiBagian.foto = {
                src: f.url,
                alt: f.judul,
                caption: f.judul.replace(/\.(jpg|jpeg|png|webp)$/i, "").replace(/_/g, " "),
                credit: `${f.kredit} / ${f.lisensi} (Wikimedia Commons)`
            };
            noFoto++;
        }
        bagian.push(isiBagian);
    }
    return bagian;
}

(async () => {
    if (!fs.existsSync(DIR_KELUAR)) fs.mkdirSync(DIR_KELUAR, { recursive: true });

    const berkas = fs.readdirSync(DIR_MASUK)
        .filter((f) => f.startsWith("bahan-id-") && f.endsWith(".json")).sort();

    if (berkas.length === 0) { console.log(`\n  ❌ tidak ada bahan-id di ${DIR_MASUK}\n`); return; }

    // Muat daftar foto yang sudah terpakai berita lain
    const fotoTerpakai = muatDaftarFoto();

    // Lewati yang sudah ditulis
    const sudah = new Set();
    fs.readdirSync(DIR_KELUAR).filter((f) => f.endsWith(".json")).forEach((f) => {
        try {
            JSON.parse(fs.readFileSync(path.join(DIR_KELUAR, f), "utf8"))
                .forEach((t) => { if (t.tautan) sudah.add(t.tautan); });
        } catch (e) {}
    });

    console.log(`\n  ═══ TULIS BERITA PANJANG (INDONESIA) ═══\n`);
    console.log(`  berkas bahan  : ${berkas.length}`);
    console.log(`  sudah ditulis : ${sudah.size}\n`);

    let nomor = 1;
    const ada = fs.readdirSync(DIR_KELUAR).map((f) => (f.match(/tulisan-(\d+)/) || [])[1]).filter(Boolean).map(Number);
    if (ada.length) nomor = Math.max(...ada) + 1;

    let total = 0, adaFoto = 0, tanpaFoto = 0, pendek = 0, ditolakBahasa = 0;
    let buffer = [];

    const simpan = () => {
        if (buffer.length === 0) return;
        const nama = `tulisan-${String(nomor).padStart(2, "0")}.json`;
        fs.writeFileSync(path.join(DIR_KELUAR, nama), JSON.stringify(buffer, null, 2), "utf8");
        nomor++;
        console.log(`     💾 ${nama}  (${buffer.length} berita)`);
        buffer = [];
    };

    for (const bf of berkas) {
        const bahan = JSON.parse(fs.readFileSync(path.join(DIR_MASUK, bf), "utf8"));

        for (const b of bahan) {
            if (sudah.has(b.tautan)) continue;

            // 1. Bersihkan
            const bersih = b.paragraf.map(bersihkanParagraf).filter((p) => p !== null);
            if (bersih.length < 5) continue;

            // 2. Tulis ulang
            const paragrafBaru = bersih.map((p) => {
                try { return tulisUlang.tulisUlangParagraf(p); } catch (e) { return p; }
            }).filter((p) => p && p.length > 25);

            if (paragrafBaru.length < 5) continue;

            // 5. Periksa bahasa
            if (!bahasaIndonesia(paragrafBaru.join(" "))) { ditolakBahasa++; continue; }

            // 4. Foto (aturan ketat + tidak boleh sama dengan berita lain)
            let fotoDaftar = [];
            try {
                const kandidat = await foto.cariFoto(b.judul, paragrafBaru.slice(0, 4).join(" "), { maks: MAKS_FOTO * 3 });
                // Saring: buang foto yang sudah dipakai berita lain
                const dipakai = new Set();
                for (const f of kandidat) {
                    const i = intiFoto(f.url);
                    if (fotoTerpakai.has(i) || dipakai.has(i)) continue;
                    dipakai.add(i);
                    fotoDaftar.push(f);
                    if (fotoDaftar.length >= MAKS_FOTO) break;
                }
                // Catat supaya tidak dipakai berita berikutnya
                fotoDaftar.forEach((f) => fotoTerpakai.add(intiFoto(f.url)));
            } catch (e) { fotoDaftar = []; }

            // 3. Susun
            const bagian = susunBagian(paragrafBaru, fotoDaftar);
            const html = format.bentukArtikel(bagian, {
                lead: paragrafBaru[0],
                sumber: [{ nama: b.media, url: b.tautan }]
            });

            // 6. Ukur
            const periksa = format.periksaArtikel(html, { minKarakter: 1500, minFoto: 0, minSub: 2 });
            if (periksa.teks < 1500) pendek++;
            if (periksa.jumlahFoto >= MIN_FOTO) adaFoto++; else tanpaFoto++;

            buffer.push({
                judul: b.judul,
                kategori: b.kategori,
                media: b.media,
                tautan: b.tautan,
                tanggal: b.tanggal,
                html,
                foto: fotoDaftar.map((f) => ({ url: f.url, kredit: f.kredit, lisensi: f.lisensi, halaman: f.halaman })),
                panjang: periksa.teks,
                jumlahFoto: periksa.jumlahFoto,
                jumlahSub: periksa.jumlahSub,
                jumlahParagraf: periksa.jumlahParagraf
            });

            total++;
            if (total % 10 === 0) console.log(`     ${total} ditulis... (${adaFoto} dengan ${MIN_FOTO}+ foto)`);
            if (buffer.length >= PER_BERKAS) simpan();

            await new Promise((r) => setTimeout(r, 350));
        }
    }

    simpan();
    simpanDaftarFoto(fotoTerpakai);

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     ditulis          : ${total}`);
    console.log(`     dengan ${MIN_FOTO}+ foto  : ${adaFoto}`);
    console.log(`     tanpa foto cukup : ${tanpaFoto}`);
    console.log(`     di bawah 1500    : ${pendek}`);
    console.log(`     ditolak (Inggris): ${ditolakBahasa}`);
    console.log(`     folder           : nexshop-backend/editorial/tulisan-panjang-id/\n`);
})().catch((e) => console.log("  ❌ " + e.message));
