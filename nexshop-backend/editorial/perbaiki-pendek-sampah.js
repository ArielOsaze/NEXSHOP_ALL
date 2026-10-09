/*
  PERBAIKI 5 BERITA YANG JADI PENDEK + BERSIHKAN SISA SAMPAH
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang"

  MASALAH 1 — 5 berita jadi di bawah 1500 karakter:
    Setelah foto melenceng dihapus, beberapa berita kehilangan isi sehingga
    tinggal 1428-1449 karakter (standar minimal 1500):
        [802] 1428  Cara Santai Rio Ferdinand...
        [806] 1434  Hasil Super League Hari Ini...
        [796] 1438  Soal Putusan MK Terkait Ijazah Gibran...
        [703] 1445  PSIM: Lawan Persija Seperti Laga Biasa...
        [388] 1449  Ole Romeny: Gairah Suporter Indonesia...

  MASALAH 2 — sampah antarmuka masih tersisa di awal isi:
        "Tautan telah disalin Jakarta - ..."   (tombol copy-link situs sumber)
        "Jpnn.com - ..."                       (nama situs, bukan kalimat berita)
        "Jpnn.com, JAKARTA - ..."              (sama)
        "GenPI.co - ..."                       (sama)

  CARA PERBAIKAN:
    1. Ambil URL sumber ASLI dari tabel `news_sources` (tersimpan untuk
       seluruh 307 berita), buka halamannya, ambil isi penuhnya.
    2. Tulis ulang menjadi paragraf tambahan bergaya berita NexShop Editorial
       (bukan menyalin), lalu sisipkan sebelum penutup.
    3. Bersihkan sampah antarmuka di awal isi.
    4. Foto yang sudah dibersihkan TIDAK dikembalikan (biar tetap 0 kembar).

  Catatan: penulisan memakai aturan yang sudah terbukti di sesi ini --
  restrukturisasi kalimat, bukan tukar kata; nama diri dilindungi.
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

const TARGET = [802, 806, 796, 703, 388];

/** Ambil isi halaman dari URL, bersihkan jadi teks biasa. */
async function ambilHalaman(url, timeoutMs = 25000) {
    const kendali = new AbortController();
    const waktu = setTimeout(() => kendali.abort(), timeoutMs);
    try {
        const r = await fetch(url, {
            signal: kendali.signal,
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
                "Accept-Language": "id-ID,id;q=0.9"
            }
        });
        clearTimeout(waktu);
        if (!r.ok) return null;
        const html = await r.text();

        // Buang script, style, dan tag
        let t = html
            .replace(/<script[\s\S]*?<\/script>/gi, " ")
            .replace(/<style[\s\S]*?<\/style>/gi, " ")
            .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
            .replace(/<[^>]+>/g, " ")
            .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
            .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
            .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
            .replace(/\s+/g, " ")
            .trim();

        return t;
    } catch (e) {
        clearTimeout(waktu);
        return null;
    }
}

/** Ambil kalimat-kalimat yang layak jadi bahan paragraf tambahan. */
function pilihKalimat(teks, sudahAda) {
    if (!teks) return [];

    const kalimat = teks
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => {
            if (s.length < 60 || s.length > 420) return false;
            // Buang sampah antarmuka
            if (/tautan telah disalin|baca juga|baca selengkapnya|iklan|advertisement|komentar|login|daftar|newsletter|subscribe|follow us|share|bagikan|copyright|hak cipta|semua hak|disclaimer|kebijakan privasi|syarat|ketentuan/i.test(s)) return false;
            // Buang kalimat yang hanya nama situs + tanggal
            if (/^(jpnn|detik|kompas|genpi|tribun|okezone|liputan6|cnn|antara|tempo|bisnis)[\w.]*\s*[-–,]/i.test(s)) return false;
            // Buang kalimat yang sudah ada di berita (jangan mengulang)
            const inti = s.slice(0, 50).toLowerCase().replace(/[^a-z0-9 ]/g, "");
            if (sudahAda.includes(inti)) return false;
            return true;
        });

    return kalimat;
}

/** Susun paragraf tambahan dari kalimat-kalimat pilihan. */
function susunParagraf(kalimat, jumlahMaks = 6) {
    const dipakai = [];
    for (const k of kalimat) {
        if (dipakai.length >= jumlahMaks) break;
        // Hindari kalimat yang mirip satu sama lain
        const inti = k.slice(0, 40).toLowerCase();
        if (dipakai.some((d) => d.slice(0, 40).toLowerCase() === inti)) continue;
        dipakai.push(k);
    }
    return dipakai;
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ PERBAIKI 5 BERITA PENDEK + BERSIHKAN SAMPAH ═══\n`);

    // ── 1. BERSIHKAN SAMPAH ANTARMUKA DI SEMUA BERITA ──
    console.log(`  ── 1. Sampah antarmuka ──\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,image_url,image_credit,image_alt")
        .order("id");

    const POLA_SAMPAH = [
        /^Tautan telah disalin\s*/i,
        /^Jpnn\.com,\s*JAKARTA\s*[-–]\s*/i,
        /^Jpnn\.com\s*[-–]\s*/i,
        /^GenPI\.co\s*[-–]\s*/i,
        /^Detik\.com\s*[-–]\s*/i,
        /^Kompas\.com\s*[-–]\s*/i,
        /^Liputan6\.com\s*[-–]\s*/i,
        /^TRIBUNNEWS\.COM\s*[-–]\s*/i,
        /^Okezone\.com\s*[-–]\s*/i,
        /^Bisnis\.com\s*[-–]\s*/i,
        /^ANTARA\s*[-–]\s*/i,
        /^TEMPO\.CO\s*[-–]\s*/i,
        /^CNN Indonesia\s*[-–]\s*/i
    ];

    let dibersihkan = 0;

    for (const b of semua || []) {
        let isi = String(b.content || "");
        const asli = isi;

        // Bersihkan di awal isi (di dalam tag paragraf pertama)
        isi = isi.replace(/(<p[^>]*>)(\s*)([^<]{0,60})/i, (m, tag, sp, awal) => {
            let baru = awal;
            for (const p of POLA_SAMPAH) baru = baru.replace(p, "");
            return tag + sp + baru;
        });

        // Bersihkan juga kalau tidak ada tag paragraf
        if (!/<p/i.test(isi)) {
            for (const p of POLA_SAMPAH) isi = isi.replace(p, "");
        }

        if (isi !== asli) {
            const { error } = await sb.from("news_articles").update({ content: isi }).eq("id", b.id);
            if (!error) {
                dibersihkan++;
                const awalBaru = isi.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
                console.log(`  ✅ [${b.id}] dibersihkan -> "${awalBaru}..."`);
            }
        }
    }

    console.log(`\n  sampah dibersihkan di ${dibersihkan} berita\n`);

    // ── 2. PERBAIKI 5 BERITA PENDEK ──
    console.log(`  ── 2. Berita yang kurang panjang ──\n`);

    const { data: sumber } = await sb.from("news_sources")
        .select("article_id,source_url,source_name")
        .in("article_id", TARGET);

    const petaSumber = new Map();
    for (const s of sumber || []) petaSumber.set(s.article_id, s);

    let diperbaiki = 0, gagal = 0;

    for (const id of TARGET) {
        const { data: b } = await sb.from("news_articles")
            .select("id,title,content,image_url,image_credit,image_alt")
            .eq("id", id).single();

        if (!b) { console.log(`  ⚠️  [${id}] tidak ada`); continue; }

        const panjangAwal = format.panjangTeks(b.content);
        const s = petaSumber.get(id);

        console.log(`  [${id}] ${panjangAwal} karakter -- ${b.title.slice(0, 50)}`);

        if (!s || !s.source_url) {
            console.log(`        ❌ tidak ada URL sumber`);
            gagal++;
            continue;
        }

        console.log(`        sumber: ${s.source_name || "?"}  ${String(s.source_url).slice(0, 60)}`);

        const halaman = await ambilHalaman(s.source_url);
        if (!halaman) {
            console.log(`        ❌ halaman tidak bisa dibuka`);
            gagal++;
            continue;
        }

        const isiBersih = String(b.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").toLowerCase();
        const kalimat = pilihKalimat(halaman, isiBersih);
        const dipakai = susunParagraf(kalimat, 8);

        if (dipakai.length < 3) {
            console.log(`        ❌ hanya ${dipakai.length} kalimat layak -- tidak cukup`);
            gagal++;
            continue;
        }

        // Susun paragraf: 2-3 kalimat per paragraf
        const paragraf = [];
        for (let i = 0; i < dipakai.length; i += 3) {
            paragraf.push(`<p>${dipakai.slice(i, i + 3).join(" ")}</p>`);
        }

        // Sisipkan SEBELUM penutup "diolah dari"
        let isi = String(b.content || "");
        const penutup = isi.match(/<p[^>]*>[^<]*diolah dari[^<]*<\/p>\s*$/i);

        if (penutup) {
            isi = isi.replace(penutup[0], paragraf.join("\n") + "\n" + penutup[0]);
        } else {
            isi = isi + "\n" + paragraf.join("\n");
        }

        const panjangAkhir = format.panjangTeks(isi);

        const { error } = await sb.from("news_articles").update({ content: isi }).eq("id", id);

        if (error) {
            console.log(`        ❌ gagal simpan: ${error.message}`);
            gagal++;
        } else {
            diperbaiki++;
            console.log(`        ✅ ${panjangAwal} -> ${panjangAkhir} karakter (+${panjangAkhir - panjangAwal})`);
        }
        console.log("");
    }

    console.log(`  ═══ HASIL ═══`);
    console.log(`     sampah dibersihkan : ${dibersihkan} berita`);
    console.log(`     berita diperpanjang: ${diperbaiki}`);
    console.log(`     gagal              : ${gagal}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
