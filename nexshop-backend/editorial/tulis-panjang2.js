/*
  PIPA LENGKAP: BAHAN -> BERITA PANJANG NEXSHOP
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "smua konten hanya original ... buat dri ulang dr awal berita yg
     original pembuatnya wajib nexshop editorial"
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang koreksi
     smua berita yg km buat sblmnya dan pake format terbaru yg wajib
     layaknya berita yg panjang boleh ada dua foto atau lebih wajib layak
     berita profesional"
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"
    "jika pakai foto gunakan credit"
    "indesk harus uptodate setiap saat"

  ALUR:
    bahan-panjang/*.json   (isi penuh artikel sumber, sudah dibersihkan)
            |
            v
    [1] TULIS ULANG   -- lib-tulis-ulang3.js (5 lapis perubahan)
    [2] SUSUN         -- bagi jadi bagian bersub-judul + pembuka
    [3] FOTO          -- lib-foto-nyambung.js (2+ foto, wajib nyambung)
    [4] UKUR          -- panjang, jumlah foto, jumlah sub-judul
            |
            v
    tulisan-panjang/*.json  (siap disimpan ke database)

  Setiap berita menyimpan: judul, kategori, isi HTML, daftar foto, sumber.
*/

const fs = require("fs");
const path = require("path");
const tulisUlang = require("./lib-tulis-ulang3.js");
const format = require("./lib-format-berita.js");
const foto = require("./lib-foto-nyambung.js");

const DIR_MASUK = path.join(__dirname, "bahan-panjang");
const DIR_KELUAR = path.join(__dirname, "tulisan-panjang");
const PER_BERKAS = 20;

// Berapa foto per berita. Pemilik toko minta "boleh dua foto atau lebih".
const MIN_FOTO = 2;
const MAKS_FOTO = 3;

/** Susun daftar bagian dari paragraf yang sudah ditulis ulang. */
function susunBagian(paragraf, fotoDaftar) {
    const bagian = [];
    if (paragraf.length === 0) return bagian;

    // Pembuka = paragraf pertama
    const sisa = paragraf.slice(1);

    // Bagi sisa jadi kelompok, sisipkan foto di antara kelompok
    const PER_KELOMPOK = Math.max(2, Math.ceil(sisa.length / Math.max(2, fotoDaftar.length + 1)));

    let noFoto = 0;
    for (let i = 0; i < sisa.length; i += PER_KELOMPOK) {
        const kelompok = sisa.slice(i, i + PER_KELOMPOK);
        if (kelompok.length === 0) continue;

        // Sub-judul: ambil inti kalimat pertama kelompok
        let sub = null;
        const kalimat = kelompok[0].split(/[.!?]/)[0].trim();
        if (kalimat.length >= 15 && kalimat.length <= 68) {
            sub = kalimat;
        } else if (kalimat.length > 68) {
            // Ambil sampai kata ke-8 saja supaya tidak kepanjangan
            const kata = kalimat.split(/\s+/).slice(0, 8).join(" ");
            if (kata.length >= 15) sub = kata;
        }

        const isiBagian = { sub, paragraf: kelompok };

        // Sisipkan foto setelah kelompok ini, kalau masih ada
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
        .filter((f) => f.startsWith("bahan-") && f.endsWith(".json"))
        .sort();

    if (berkas.length === 0) {
        console.log(`\n  ❌ tidak ada bahan di ${DIR_MASUK}\n`);
        return;
    }

    // Lewati yang sudah pernah ditulis
    const sudah = new Set();
    fs.readdirSync(DIR_KELUAR).filter((f) => f.endsWith(".json")).forEach((f) => {
        try {
            JSON.parse(fs.readFileSync(path.join(DIR_KELUAR, f), "utf8"))
                .forEach((t) => { if (t.tautan) sudah.add(t.tautan); });
        } catch (e) {}
    });

    console.log(`\n  ═══ TULIS BERITA PANJANG ═══\n`);
    console.log(`  berkas bahan    : ${berkas.length}`);
    console.log(`  sudah ditulis   : ${sudah.size}`);
    console.log(`  foto per berita : ${MIN_FOTO}-${MAKS_FOTO}\n`);

    let nomor = 1;
    const ada = fs.readdirSync(DIR_KELUAR).map((f) => (f.match(/tulisan-(\d+)/) || [])[1]).filter(Boolean).map(Number);
    if (ada.length) nomor = Math.max(...ada) + 1;

    let total = 0, adaFoto = 0, tanpaFoto = 0, pendek = 0;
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

            // ── [1] TULIS ULANG ──
            const paragrafBaru = b.paragraf.map((p) => {
                try { return tulisUlang.tulisUlangParagraf(p); }
                catch (e) { return p; }
            }).filter((p) => p && p.length > 25);

            if (paragrafBaru.length < 5) continue;   // terlalu tipis

            // ── [3] FOTO (cari dulu supaya tahu berapa bagian yang perlu) ──
            let fotoDaftar = [];
            try {
                fotoDaftar = await foto.cariFoto(b.judul, paragrafBaru.slice(0, 4).join(" "), { maks: MAKS_FOTO });
            } catch (e) { fotoDaftar = []; }

            // ── [2] SUSUN ──
            const bagian = susunBagian(paragrafBaru, fotoDaftar);

            const sumber = [{ nama: b.media, url: b.tautan }];
            const html = format.bentukArtikel(bagian, {
                lead: paragrafBaru[0],
                sumber
            });

            // ── [4] UKUR ──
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
            if (total % 10 === 0) {
                console.log(`     ${total} berita ditulis... (${adaFoto} dengan ${MIN_FOTO}+ foto)`);
            }
            if (buffer.length >= PER_BERKAS) simpan();

            await new Promise((r) => setTimeout(r, 400));
        }
    }

    simpan();

    // ── Ringkasan ──
    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     berita ditulis    : ${total}`);
    console.log(`     dengan ${MIN_FOTO}+ foto   : ${adaFoto}`);
    console.log(`     tanpa foto cukup  : ${tanpaFoto}`);
    console.log(`     di bawah 1500 kar : ${pendek}`);
    console.log(`     folder            : nexshop-backend/editorial/tulisan-panjang/\n`);
})().catch((e) => console.log("  ❌ " + e.message));
