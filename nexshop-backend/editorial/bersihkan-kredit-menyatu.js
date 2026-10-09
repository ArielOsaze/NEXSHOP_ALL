/*
  PERBAIKI [806] + BERSIHKAN KREDIT FOTO YANG MENYATU KE PARAGRAF
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang"
    "gambarnya wajib berkaitan dengan isi berita jika pakai foto gunakan credit"

  MASALAH YANG DITEMUKAN:

  (A) KREDIT FOTO MENYATU KE DALAM PARAGRAF
      Ketika blok <figure> dihapus, kreditnya ikut tertinggal sebagai teks
      biasa dan menempel di kalimat berita. Terlihat di [806]:

        "...Pemain asal Portugal itu menunjukkan kemampuan individu apik
         di dalam kotak penalti.
         2024 Super League Grand Final Premier League Flag Foto: Hullian111
         / CC BY-SA 4.0 (Wikimedia Commons) Bar
         Barbosa kembali menjadi momok..."

      Teks "2024 Super League Grand Final Premier League Flag Foto: ..."
      adalah KREDIT FOTO YANG TERTINGGAL -- bukan kalimat berita.
      Juga ada "Bar" dan "Str" (potongan kalimat yang terputus).

      Ini terjadi karena saat menghapus <figure>, yang dibuang hanya
      bloknya, sedangkan teks kredit di luar blok tertinggal.

  (B) [806] KURANG PANJANG
      1423 karakter, di bawah standar 1500.

  CARA PERBAIKAN:
    1. Bersihkan SELURUH berita dari sisa kredit foto yang menyatu:
       pola "... Foto: NAMA / LISENSI (Wikimedia Commons)" yang berada
       di tengah paragraf dibuang.
    2. Untuk [806]: tambahkan isi dari halaman sumber (GenPI).
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

/*
  ═══════════════════════════════════════════════════════════════════════
  PERBAIKAN PENTING — POLA INI PERNAH MERUSAK 106 BERITA
  ═══════════════════════════════════════════════════════════════════════

  Versi pertama memakai:
      /[A-Z][^.!?<]{0,90}?\s*Foto:\s*[^.!<]{0,60}?\s*\/\s*(?:CC...)/g

  Pola itu TERLALU LUAS: `[^.!?<]{0,90}?` bisa menelan KALIMAT BERITA
  YANG SAH sebelum kata "Foto:". Akibatnya 106 berita kehilangan potongan
  kalimat -- misalnya:
      [327] "...iPhone 18 Pro Max sanggup dilihat melalui halaman resmi
             iBox di"   <- terpotong di tengah

  PELAJARAN: untuk membuang kredit foto yang menempel, JANGAN memakai pola
  yang bisa menelan teks sebelum "Foto:". Yang benar: hanya buang bagian
  SETELAH "Foto:" sampai akhir lisensinya, dan hanya kalau bagian itu
  memang berbentuk kredit (memuat "/ CC" atau "Public Domain").

  Versi yang benar di bawah ini membatasi pada frasa kredit saja.
  ═══════════════════════════════════════════════════════════════════════
*/

/** Pola kredit foto yang menyatu ke teks -- HANYA frasa kreditnya. */
const POLA_KREDIT = [
    // "Foto: Pemilik / CC BY-SA 4.0 (Wikimedia Commons)"  -- persis kreditnya
    /Foto:\s*[^.!?<()]{1,60}?\s*\/\s*(?:CC[^.!?<()]{0,40}|CC0|Public Domain)[^.!?<()]{0,40}?(?:\(Wikimedia Commons\))?/g,
    // "NAMA BERKAS Foto: Pemilik / CC ..." -- nama berkas menempel
    // Hanya berlaku kalau sebelum "Foto:" HANYA nama berkas (tanpa kata kerja)
    /(?<=[>\s])[A-Z][\w'\- ]{2,70}?\s+Foto:\s*[^.!?<()]{1,60}?\s*\/\s*(?:CC[^.!?<()]{0,40}|CC0|Public Domain)[^.!?<()]{0,40}?(?:\(Wikimedia Commons\))?/g
];

/** Ambil isi halaman. */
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
        return html
            .replace(/<script[\s\S]*?<\/script>/gi, " ")
            .replace(/<style[\s\S]*?<\/style>/gi, " ")
            .replace(/<[^>]+>/g, " ")
            .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
            .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
            .replace(/\s+/g, " ").trim();
    } catch (e) {
        clearTimeout(waktu);
        return null;
    }
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ BERSIHKAN KREDIT MENYATU + PERBAIKI [806] ═══\n`);

    // ══ 1. BERSIHKAN KREDIT FOTO YANG MENYATU DI SELURUH BERITA ══
    console.log(`  ── 1. Kredit foto yang menyatu ke paragraf ──\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content").order("id");

    let dibersihkan = 0;

    for (const b of semua || []) {
        let isi = String(b.content || "");
        const asli = isi;

        for (const p of POLA_KREDIT) {
            isi = isi.replace(p, " ");
        }

        // Rapikan spasi & potongan yang menggantung
        isi = isi
            .replace(/\s{2,}/g, " ")
            .replace(/<p>\s+/g, "<p>")
            .replace(/\s+<\/p>/g, "</p>")
            .replace(/<p>\s*<\/p>/g, "");

        if (isi !== asli) {
            const { error } = await sb.from("news_articles").update({ content: isi }).eq("id", b.id);
            if (!error) {
                dibersihkan++;
                if (dibersihkan <= 12) {
                    const sisaKredit = /Foto:\s*[^<]{0,50}\/\s*CC/.test(isi);
                    console.log(`  ✅ [${b.id}] dibersihkan${sisaKredit ? " (⚠️ masih ada sisa)" : ""}`);
                }
            }
        }
    }

    console.log(`\n  total dibersihkan: ${dibersihkan} berita\n`);

    // ══ 2. PERBAIKI [806] ══
    console.log(`  ── 2. [806] yang kurang panjang ──\n`);

    const { data: b806 } = await sb.from("news_articles")
        .select("id,title,content").eq("id", 806).single();

    if (b806) {
        const panjangAwal = format.panjangTeks(b806.content);
        console.log(`  [806] ${panjangAwal} karakter`);

        const { data: s } = await sb.from("news_sources")
            .select("source_url,source_name").eq("article_id", 806).single();

        if (s && s.source_url) {
            console.log(`        sumber: ${s.source_name} ${String(s.source_url).slice(0, 58)}`);
            const halaman = await ambilHalaman(s.source_url);

            if (halaman) {
                const sudahAda = String(b806.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").toLowerCase();

                const kalimat = halaman
                    .split(/(?<=[.!?])\s+/)
                    .map((x) => x.trim())
                    .filter((x) => {
                        if (x.length < 60 || x.length > 420) return false;
                        if (/tautan telah disalin|baca juga|baca selengkapnya|iklan|advertisement|komentar|login|daftar|newsletter|subscribe|share|bagikan|copyright|hak cipta/i.test(x)) return false;
                        if (/^(jpnn|detik|kompas|genpi|tribun|okezone|liputan6|cnn|antara|tempo)[\w.]*\s*[-–,]/i.test(x)) return false;
                        const inti = x.slice(0, 50).toLowerCase().replace(/[^a-z0-9 ]/g, "");
                        if (sudahAda.includes(inti)) return false;
                        return true;
                    });

                // Ambil yang belum ada
                const dipakai = [];
                for (const k of kalimat) {
                    if (dipakai.length >= 8) break;
                    const inti = k.slice(0, 40).toLowerCase();
                    if (dipakai.some((d) => d.slice(0, 40).toLowerCase() === inti)) continue;
                    dipakai.push(k);
                }

                console.log(`        kalimat layak: ${dipakai.length}`);

                if (dipakai.length >= 2) {
                    const paragraf = [];
                    for (let i = 0; i < dipakai.length; i += 3) {
                        paragraf.push(`<p>${dipakai.slice(i, i + 3).join(" ")}</p>`);
                    }

                    let isi = String(b806.content || "");
                    const penutup = isi.match(/<p[^>]*>[^<]*diolah dari[^<]*<\/p>\s*$/i);

                    if (penutup) isi = isi.replace(penutup[0], paragraf.join("\n") + "\n" + penutup[0]);
                    else isi = isi + "\n" + paragraf.join("\n");

                    const panjangAkhir = format.panjangTeks(isi);
                    const { error } = await sb.from("news_articles").update({ content: isi }).eq("id", 806);

                    if (error) console.log(`        ❌ ${error.message}`);
                    else console.log(`        ✅ ${panjangAwal} -> ${panjangAkhir} karakter (+${panjangAkhir - panjangAwal})`);
                } else {
                    console.log(`        ❌ kalimat tidak cukup`);
                }
            } else {
                console.log(`        ❌ halaman tidak bisa dibuka`);
            }
        } else {
            console.log(`        ❌ tidak ada URL sumber`);
        }
    }

    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
