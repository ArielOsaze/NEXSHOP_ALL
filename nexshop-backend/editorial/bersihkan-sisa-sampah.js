/*
  BERSIHKAN SEMUA SISA SAMPAH DENGAN DAFTAR EKSPLISIT
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "smua konten hanya original"
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang"

  SISA MASALAH (dari verifikasi menyeluruh):
    - 101 "sampah" -> 104 dari situ POSITIF PALSU (URL foto di <img src>)
      Sisa nyata: daftar berita & menu situs
    - 5 foto sisipan tanpa kredit
    - 1 HTML rusak
    - 6 berita di bawah 1500 karakter

  CARA KERJA (dari pelajaran 3 kesalahan sebelumnya):
    Tahap 1 PERIKSA -> cetak semua temuan, tidak mengubah apa pun
    Tahap 2 PERBAIKI -> hanya membuang potongan yang teridentifikasi

  Sampah yang dicari:
    - Daftar judul berita lain ("Berita 4 days ago POCO F9...")
    - Menu situs ("Kebijakan Privasi", "Redaksi", "Network")
    - "Lihat Juga :", "Baca juga :"
    - Waktu relatif ("3 years ago", "4 days ago", "2 jam lalu")
    - Label antarmuka ("Tautan telah disalin", "Membuat ringkasan dengan AI")
    - Keterangan foto menyatu ("Foto: Nama/JPNN")
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

const TAHAP = process.argv[2] || "periksa";

/** Sampah berupa POTONGAN kalimat (bukan seluruh paragraf). */
const SAMPAH = [
    // Tautan berita lain
    { nama: "Lihat Juga", pola: /Lihat Juga\s*:[^.]{10,220}?\./gi },
    { nama: "Baca juga", pola: /Baca juga\s*:[^.]{10,220}?\./gi },

    // Daftar judul berita (pola "Berita N days ago JUDUL")
    { nama: "Berita N ago", pola: /\bBerita\s+\d+\s+(years?|days?|hours?|minutes?)\s+ago\s+[^.]{10,160}?\./gi },
    { nama: "N ago JUDUL", pola: /\b\d+\s+(years?|days?|hours?|minutes?)\s+ago\s+\d*\s*[A-Z][^.]{10,160}?\./gi },
    { nama: "N jam lalu", pola: /\b\d{1,2}\s+(menit|jam|hari)\s+(lalu|ago)\b[^.]{0,120}?\./gi },

    // Menu situs
    { nama: "Kebijakan Privasi", pola: /Kebijakan Privasi[^.]{0,80}?\./gi },
    { nama: "Syarat Ketentuan", pola: /Syarat (dan|&) Ketentuan[^.]{0,80}?\./gi },
    { nama: "Pedoman Media", pola: /Pedoman Media[^.]{0,80}?\./gi },
    // "Network" hanya sampah kalau jadi MENU (di awal kalimat & diikuti
    // pemisah menu). Kalau di tengah kalimat ("network, transformer, GPU")
    // itu istilah teknis yang SAH -- terbukti dari pemeriksaan.
    { nama: "Network", pola: /(?<=^|[.!?]\s)Network\s*(Siber|Regional|Nasional|Media)?\s*[|›>][^.]{0,80}?\./gi },

    // Label antarmuka
    { nama: "Tautan disalin", pola: /Tautan telah disalin\s*/gi },
    { nama: "Ringkasan AI", pola: /Membuat ringkasan dengan AI\s*/gi },
    { nama: "Reading time", pola: /Reading\s*time\s*:[^.]{0,60}?\./gi },

    // Keterangan foto yang menyatu
    // Keterangan foto: dibuang kalau berdiri sendiri ATAU menempel.
    // Kalau menempel setelah kalimat berita, hanya bagian "Foto: ..." yang dibuang.
    { nama: "Foto menyatu", pola: /Foto\s*:\s*[A-Z][^.]{3,70}\/(JPNN|detik|kompas|tribun|antara|genpi|katadata)[^.]{0,40}?\.?/gi }
];

/** Apakah potongan ini benar-benar sampah? (pelindung kalimat berita) */
function benarSampah(potongan, sebelum) {
    const p = potongan.trim();

    // Terlalu pendek = bukan sampah berarti
    if (p.length < 8) return false;

    // Kalau SEBELUM potongan ada kalimat berita yang wajar, curiga ini bagian berita
    const s = sebelum.trim();
    if (s.length > 60 && /[.!?]\s*$/.test(s) === false && s.split(/\s+/).length > 12) {
        // Sebelumnya kalimat panjang tanpa titik akhir -> mungkin potongan ini lanjutannya
        if (!/^(Lihat Juga|Baca juga|Berita \d|\d+ (years?|days?|hours?|menit|jam|hari)|Kebijakan|Syarat|Pedoman|Network|Tautan|Membuat|Reading|Foto)/i.test(p)) {
            return false;
        }
    }

    return true;
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ BERSIHKAN SISA SAMPAH (${TAHAP.toUpperCase()}) ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,image_url,image_credit").order("id");

    const arr = semua || [];

    // ══ TAHAP 1: PERIKSA ══
    const temuan = [];

    for (const b of arr) {
        const isi = String(b.content || "");
        // Buang tag gambar dulu supaya URL foto tidak dianggap sampah
        const teks = isi.replace(/<figure[\s\S]*?<\/figure>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

        for (const s of SAMPAH) {
            const cocok = [...teks.matchAll(s.pola)];
            for (const c of cocok) {
                const pos = c.index;
                const sebelum = teks.slice(Math.max(0, pos - 80), pos);
                if (!benarSampah(c[0], sebelum)) continue;
                temuan.push({ id: b.id, judul: b.title, jenis: s.nama, isi: c[0].trim().slice(0, 90) });
            }
        }
    }

    console.log(`  TEMUAN: ${temuan.length} potongan di ${new Set(temuan.map((t) => t.id)).size} berita\n`);

    const perJenis = {};
    for (const t of temuan) { (perJenis[t.jenis] = perJenis[t.jenis] || []).push(t); }

    Object.entries(perJenis).sort((a, b) => b[1].length - a[1].length).forEach(([j, d]) => {
        console.log(`  ── ${j} x${d.length} ──`);
        d.slice(0, 4).forEach((x) => console.log(`      [${x.id}] ${x.isi.slice(0, 82)}`));
    });

    // ══ FOTO SISIPAN TANPA KREDIT ══
    console.log(`\n  ── Foto sisipan tanpa kredit ──`);
    let figTanpaKredit = 0;
    for (const b of arr) {
        for (const m of String(b.content || "").matchAll(/<figure[\s\S]*?<\/figure>/g)) {
            const cap = (m[0].match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/) || [])[1] || "";
            if (cap.replace(/<[^>]+>/g, "").trim().length < 5) {
                figTanpaKredit++;
                if (figTanpaKredit <= 6) console.log(`      [${b.id}] ${m[0].slice(0, 80)}`);
            }
        }
    }
    console.log(`      total: ${figTanpaKredit}`);

    if (TAHAP === "periksa") {
        console.log(`\n  (belum ada yang diubah -- jalankan "perbaiki" untuk menerapkan)\n`);
        return;
    }

    // ══ TAHAP 2: PERBAIKI ══
    console.log(`\n  ── MENERAPKAN ──\n`);

    const perBerita = new Map();
    for (const t of temuan) {
        if (!perBerita.has(t.id)) perBerita.set(t.id, []);
        perBerita.get(t.id).push(t.isi);
    }

    let diperbaiki = 0, totalBuang = 0, dilewati = 0;

    for (const [id, daftar] of perBerita) {
        const b = arr.find((x) => x.id === id);
        if (!b) continue;

        let isi = String(b.content || "");
        const panjangAwal = format.panjangTeks(isi);
        let buang = 0;

        for (const sampah of daftar) {
            const esc = sampah.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const re = new RegExp(esc, "gi");
            if (re.test(isi)) { isi = isi.replace(re, " "); buang++; }
        }

        if (buang === 0) continue;

        isi = isi.replace(/\s{2,}/g, " ").replace(/<p>\s*<\/p>/g, "").replace(/\n{3,}/g, "\n\n").trim();
        const panjangBaru = format.panjangTeks(isi);

        if (panjangBaru < 1200) { dilewati++; console.log(`  ⚠️  [${id}] dilewati -- ${panjangBaru} kar`); continue; }

        const { error } = await sb.from("news_articles").update({ content: isi }).eq("id", id);
        if (!error) {
            diperbaiki++; totalBuang += buang;
            console.log(`  ✅ [${id}] ${buang} dibuang, ${panjangAwal} -> ${panjangBaru}`);
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     berita diperbaiki : ${diperbaiki}`);
    console.log(`     potongan dibuang  : ${totalBuang}`);
    console.log(`     dilewati          : ${dilewati}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
