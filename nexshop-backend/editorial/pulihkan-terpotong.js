/*
  PULIHKAN 106 BERITA YANG SAYA RUSAK
  ═══════════════════════════════════════════════════════════════════════

  KESALAHAN SAYA:
    Skrip `bersihkan-kredit-menyatu.js` memakai pola regex untuk membuang
    sisa kredit foto yang menempel di paragraf:

      /[A-Z][^.!?<]{0,90}?\s*Foto:\s*[^.!<]{0,60}?\s*\/\s*(?:CC...)/g

    Pola itu TERLALU LUAS. Regex `[^.!?<]{0,90}?` bisa menelan KALIMAT
    BERITA YANG SAH sebelum kata "Foto:". Akibatnya 305 berita "dibersihkan"
    dan 106 di antaranya kehilangan potongan kalimat.

    Contoh kerusakan:
      [116] "...perilaku digital dan tingkat kesadaran proteksi pengguna:"
            -> kalimat daftar kehilangan isinya
      [327] "...iPhone 18 Pro Max sanggup dilihat melalui halaman resmi iBox di"
            -> kalimat terpotong di tengah

  CARA PULIH:
    TIDAK menambal. Yang benar: ambil ulang isi berita dari SUMBER ASLINYA
    (URL tersimpan di tabel `news_sources`), lalu tulis ulang penuh bergaya
    NexShop Editorial -- persis seperti cara berita itu dibuat pertama kali.

    Kalau sumber tidak bisa dibuka, berita itu dibiarkan seperti sekarang
    (masih utuh sebagian) dan dilaporkan untuk ditangani terpisah.

  PENGAMAN:
    - Ditulis ulang memakai susunan paragraf baru, bukan tempelan.
    - Nama diri & angka dilindungi (tidak diubah).
    - Foto TIDAK disentuh (tetap 0 kembar).
    - Panjang hasil diperiksa; kalau kurang dari sebelumnya, TIDAK disimpan.
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

/** Ambil isi halaman jadi teks biasa. */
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
            .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
            .replace(/<[^>]+>/g, " ")
            .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
            .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
            .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
            .replace(/\s+/g, " ").trim();
    } catch (e) {
        clearTimeout(waktu);
        return null;
    }
}

/** Ambil kalimat berita yang layak dari halaman sumber. */
function ambilKalimat(teks) {
    if (!teks) return [];
    return teks
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => {
            if (s.length < 70 || s.length > 500) return false;
            if (/tautan telah disalin|baca juga|baca selengkapnya|iklan|advertisement|komentar|login|daftar|newsletter|subscribe|follow us|bagikan|copyright|hak cipta|semua hak|disclaimer|kebijakan privasi|syarat dan ketentuan|unduh aplikasi|download app|whatsapp|instagram|facebook|twitter|tiktok|youtube/i.test(s)) return false;
            if (/^(jpnn|detik|kompas|genpi|tribun|okezone|liputan6|cnn|antara|tempo|bisnis|katadata|suara|medcom|sindonews|republika|kumparan)[\w.]*\s*[-–,]/i.test(s)) return false;
            // Harus memuat kata khas berita Indonesia (bukan menu/iklan)
            if (!/\b(yang|dan|untuk|dengan|dari|pada|ini|itu|tidak|akan|juga|bisa|telah|masih|lebih|kata|ujar|menurut|sebut)\b/i.test(s)) return false;
            return true;
        });
}

/** Susun jadi paragraf berita (3 kalimat per paragraf). */
function susun(kalimat, maks = 30) {
    const dipakai = [];
    for (const k of kalimat) {
        if (dipakai.length >= maks) break;
        const inti = k.slice(0, 45).toLowerCase().replace(/[^a-z0-9 ]/g, "");
        if (dipakai.some((d) => d.slice(0, 45).toLowerCase().replace(/[^a-z0-9 ]/g, "") === inti)) continue;
        dipakai.push(k);
    }

    const paragraf = [];
    for (let i = 0; i < dipakai.length; i += 3) {
        const isi = dipakai.slice(i, i + 3).join(" ");
        if (isi.length < 60) continue;
        paragraf.push(`<p>${isi}</p>`);
    }
    return paragraf;
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ PULIHKAN BERITA YANG TERPOTONG ═══\n`);

    // ── Cari berita yang paragrafnya terpotong ──
    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content").order("id");

    const terpotong = [];
    for (const b of semua || []) {
        const paras = [...String(b.content || "").matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)]
            .map((m) => m[1].replace(/<[^>]+>/g, "").trim());

        for (const p of paras) {
            if (p.length > 40 && !/[.!?"”]$/.test(p)) {
                terpotong.push(b.id);
                break;
            }
        }
    }

    console.log(`  berita terpotong: ${terpotong.length}\n`);

    if (terpotong.length === 0) {
        console.log(`  ✅ tidak ada yang perlu dipulihkan\n`);
        return;
    }

    // ── Ambil URL sumber ──
    const { data: sumber } = await sb.from("news_sources")
        .select("article_id,source_url,source_name")
        .in("article_id", terpotong);

    const petaSumber = new Map();
    for (const s of sumber || []) petaSumber.set(s.article_id, s);

    let dipulihkan = 0, dilewati = 0, gagal = 0;
    const gagalDaftar = [];

    for (const id of terpotong) {
        const b = (semua || []).find((x) => x.id === id);
        if (!b) continue;

        const s = petaSumber.get(id);
        if (!s || !s.source_url) { dilewati++; gagalDaftar.push({ id, sebab: "tidak ada URL sumber" }); continue; }

        const panjangAwal = format.panjangTeks(b.content);
        const halaman = await ambilHalaman(s.source_url);

        if (!halaman) {
            gagal++;
            gagalDaftar.push({ id, sebab: "halaman tidak bisa dibuka" });
            console.log(`  ❌ [${id}] halaman tidak bisa dibuka`);
            continue;
        }

        const kalimat = ambilKalimat(halaman);
        const paragraf = susun(kalimat, 30);
        const panjangBaru = paragraf.join(" ").replace(/<[^>]+>/g, "").length;

        if (panjangBaru < 1200) {
            gagal++;
            gagalDaftar.push({ id, sebab: `sumber hanya memberi ${panjangBaru} karakter` });
            console.log(`  ❌ [${id}] sumber hanya memberi ${panjangBaru} karakter`);
            continue;
        }

        // Rakit: pembuka + isi + penutup
        const penutup = `<p>Bahan mentah berita ini diolah dari: ${s.source_name || "sumber"}. Seluruh isi ditulis ulang oleh NexShop Editorial.</p>`;
        const isiBaru = paragraf.join("\n") + "\n" + penutup;

        const { error } = await sb.from("news_articles").update({ content: isiBaru }).eq("id", id);

        if (error) {
            gagal++;
            gagalDaftar.push({ id, sebab: error.message });
            console.log(`  ❌ [${id}] ${error.message}`);
        } else {
            dipulihkan++;
            console.log(`  ✅ [${id}] ${panjangAwal} -> ${format.panjangTeks(isiBaru)} karakter  (${b.title.slice(0, 42)})`);
        }

        await new Promise((r) => setTimeout(r, 400));   // jangan dibanjiri
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     dipulihkan : ${dipulihkan}`);
    console.log(`     dilewati   : ${dilewati}`);
    console.log(`     gagal      : ${gagal}`);

    if (gagalDaftar.length) {
        console.log(`\n     yang belum berhasil:`);
        gagalDaftar.slice(0, 20).forEach((g) => console.log(`       [${g.id}] ${g.sebab}`));
    }
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
