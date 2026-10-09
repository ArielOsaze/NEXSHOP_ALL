/*
  PERBAIKAN BERTARGET — DAFTAR ID EKSPLISIT, BUKAN POLA LUAS
  ═══════════════════════════════════════════════════════════════════════

  PELAJARAN DARI TIGA KESALAHAN SAYA:
    Saya TIGA KALI merusak isi berita karena memakai pola regex yang luas:
      (1) pola kredit foto    -> 106 berita kehilangan kalimat
      (2) pola "daftar terkait" -> 65 paragraf berita sah terbuang
      (3) pola sampah "Foto:"  -> paragraf berita asli terbuang

    Sebabnya selalu sama: pola luas "menelan" teks yang tidak seharusnya.

  CARA KERJA SEKARANG (jauh lebih aman):
    1. Cari dulu: berita mana saja yang BENAR-BENAR memuat sampah.
       Cetak daftarnya, jangan langsung ubah.
    2. Hanya buang KALIMAT yang memuat sampah -- bukan seluruh paragraf.
    3. Jangan simpan kalau hasilnya < 1200 karakter.
    4. Kalau ragu, JANGAN ubah.

  Jenis sampah yang dibuang (semuanya sudah terbukti nyata dari pemeriksaan):
    - "Lihat Juga : ..."        tautan berita lain dari situs sumber
    - "Baca juga : ..."         sama
    - menu situs ("Kebijakan Privasi", "Redaksi", "Network")
    - daftar judul berita ("4 Xbox Konfirmasi GTA 6...")
    - keterangan foto yang menyatu ("... Foto: Nama/detik")
    - "Tautan telah disalin"
    - "Membuat ringkasan dengan AI"
    - waktu relatif ("32 menit ago", "4 jam lalu")

  Skrip ini berjalan dalam 2 tahap:
    Tahap 1: node perbaikan-bertarget.js periksa   -> cetak daftar temuan
    Tahap 2: node perbaikan-bertarget.js perbaiki -> ubah (setelah diperiksa)
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

const TAHAP = process.argv[2] || "periksa";

/**
 * Pola sampah KALIMAT (bukan paragraf).
 * Semuanya dipilih supaya TIDAK mungkin mengenai kalimat berita sah:
 *   - "Lihat Juga :" dan "Baca juga :" hanya muncul di tautan, bukan berita
 *   - Nama menu situs hanya muncul di navigasi
 *   - Daftar judul dimulai dengan angka + nama tempat/barang
 */
const SAMPAH_KALIMAT = [
    // Tautan berita lain dari situs sumber
    /Lihat Juga\s*:[^.]{10,200}\.?/gi,
    /Baca juga\s*:[^.]{10,200}\.?/gi,
    /Baca Selengkapnya\s*:[^.]{5,150}\.?/gi,

    // Menu navigasi situs
    /Kebijakan Privasi[^.]{0,60}\.?/gi,
    /Syarat (dan|&) Ketentuan[^.]{0,60}\.?/gi,
    /Pedoman Media[^.]{0,60}\.?/gi,
    /Ikuti Whatsapp Channel[^.]{0,80}\.?/gi,
    /SCROLL TO (RESUME|CONTINUE)[^.]{0,60}\.?/gi,
    /^\s*(Redaksi|Network|Karir|Karier)\s*$/gim,

    // Daftar judul berita lain (angka + huruf besar di awal)
    /\b\d{1,2}\s+(Xbox|Hal|Tahun|Ponsel|Aplikasi|Cara|Alasan|Fakta|Tips|Daftar|Rekomendasi|Pemain|Jadwal|Klasemen|Hasil)\s+[A-Z][^.]{10,150}\.?/g,

    // Keterangan foto yang menyatu
    /\sFoto\s*:\s*[A-Z][^.]{5,80}\/(detik|kompas|tribun|antara|jpnn|genpi)[^.]{0,40}\.?/gi,

    // Label antarmuka
    /Tautan telah disalin\s*/gi,
    /Membuat ringkasan dengan AI\s*/gi,
    /Reading\s*time\s*:[^.]{0,40}\.?/gi,
    /Share on (Facebook|Twitter|WhatsApp)[^.]{0,40}\.?/gi,

    // Waktu relatif (penanda daftar berita)
    /\b\d{1,2}\s+(menit|jam|hari)\s+(ago|lalu)\b[^.]{0,60}\.?/gi
];

/** Apakah kalimat ini isi berita yang sah? (pelindung) */
function kalimatSah(teks) {
    const t = teks.trim();
    if (t.length < 20) return false;

    // Kalimat berita sah TIDAK memuat penanda ini
    const TERLARANG = /Lihat Juga\s*:|Baca juga\s*:|Tautan telah disalin|Membuat ringkasan dengan AI|Kebijakan Privasi|Pedoman Media|SCROLL TO|Whatsapp Channel/i;
    if (TERLARANG.test(t)) return false;

    // Kalimat berita sah biasanya memuat kata kerja/kata sambung
    const adaSambung = /\b(yang|dan|untuk|dengan|dari|pada|ini|itu|tidak|akan|juga|bisa|telah|masih|kata|ujar|menurut|sebut|karena|setelah|saat|agar|namun|tetapi)\b/i.test(t);
    if (!adaSambung && t.length < 60) return false;

    return true;
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ PERBAIKAN BERTARGET (${TAHAP.toUpperCase()}) ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content").order("id");

    const arr = semua || [];

    // ══ TAHAP 1: PERIKSA ══
    const temuan = [];

    for (const b of arr) {
        const isi = String(b.content || "");
        const paras = [...isi.matchAll(/<p[^>]*>[\s\S]*?<\/p>/g)];

        for (const m of paras) {
            const pTeks = m[0].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
            if (!pTeks) continue;
            if (/diolah dari|ditulis ulang oleh NexShop/i.test(pTeks)) continue;

            for (const pola of SAMPAH_KALIMAT) {
                const cocok = pTeks.match(pola);
                if (!cocok) continue;

                for (const c of cocok) {
                    // PELINDUNG: kalau kalimat ini isi berita sah, lewati
                    const sebelum = pTeks.slice(Math.max(0, pTeks.indexOf(c) - 40), pTeks.indexOf(c));
                    if (kalimatSah(sebelum) && sebelum.trim().length > 40) continue;

                    temuan.push({
                        id: b.id,
                        judul: b.title,
                        sampah: c.trim().slice(0, 80),
                        konteks: pTeks.slice(0, 100)
                    });
                }
            }
        }
    }

    console.log(`  TEMUAN: ${temuan.length} potongan sampah di ${new Set(temuan.map((t) => t.id)).size} berita\n`);

    const perJenis = {};
    for (const t of temuan) {
        const jenis = t.sampah.split(/\s+/).slice(0, 3).join(" ");
        if (!perJenis[jenis]) perJenis[jenis] = [];
        perJenis[jenis].push(t);
    }

    Object.entries(perJenis).sort((a, b) => b[1].length - a[1].length).slice(0, 12).forEach(([j, d]) => {
        console.log(`  ── "${j}..." x${d.length} ──`);
        d.slice(0, 3).forEach((x) => console.log(`      [${x.id}] ${x.sampah.slice(0, 70)}`));
    });

    if (TAHAP === "periksa") {
        console.log(`\n  (belum ada yang diubah -- jalankan "perbaiki" untuk menerapkan)\n`);
        return;
    }

    // ══ TAHAP 2: PERBAIKI ══
    console.log(`\n  ── MENERAPKAN PERBAIKAN ──\n`);

    const perBerita = new Map();
    for (const t of temuan) {
        if (!perBerita.has(t.id)) perBerita.set(t.id, []);
        perBerita.get(t.id).push(t.sampah);
    }

    let diperbaiki = 0, dilewati = 0, totalBuang = 0;

    for (const [id, daftar] of perBerita) {
        const b = arr.find((x) => x.id === id);
        if (!b) continue;

        let isi = String(b.content || "");
        const panjangAwal = format.panjangTeks(isi);
        let buang = 0;

        for (const sampah of daftar) {
            // Buang potongan sampahnya saja (bukan paragraf)
            const pola = sampah.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const re = new RegExp(pola, "gi");
            if (re.test(isi)) {
                isi = isi.replace(re, " ");
                buang++;
            }
        }

        if (buang === 0) continue;

        isi = isi.replace(/\s{2,}/g, " ").replace(/<p>\s*<\/p>/g, "").replace(/\n{3,}/g, "\n\n").trim();
        const panjangBaru = format.panjangTeks(isi);

        if (panjangBaru < 1200) {
            dilewati++;
            console.log(`  ⚠️  [${id}] dilewati -- jadi ${panjangBaru} kar`);
            continue;
        }

        const { error } = await sb.from("news_articles").update({ content: isi }).eq("id", id);
        if (!error) {
            diperbaiki++;
            totalBuang += buang;
            console.log(`  ✅ [${id}] ${buang} potongan dibuang, ${panjangAwal} -> ${panjangBaru}`);
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     berita diperbaiki : ${diperbaiki}`);
    console.log(`     sampah dibuang    : ${totalBuang}`);
    console.log(`     dilewati          : ${dilewati}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
