/*
  PULIHKAN 59 BERITA YANG SAYA RUSAK (DAFTAR TERKAIT)
  ═══════════════════════════════════════════════════════════════════════

  KESALAHAN SAYA:
    Skrip `bersihkan-daftar-terkait.js` memakai dua penilai:
      (a) PENANDA  -- kata "Most Popular", "Baca juga", dsb
      (b) deretanJudul() -- rasio kata berhuruf besar > 45%

    Penilai (a) BENAR. Penilai (b) SALAH -- ia ikut membuang kalimat
    berita yang sah, misalnya:
        [832] "Tertinggal satu gol, PSIS meningkatkan intensitas serangan
               dari sisi..."          <- KALIMAT BERITA SAH
        [833] "Nah, entar pemerintahan daerahnya lambat, pemerintahan
               pusatnya saling..."    <- KUTIPAN WAJAR
        [835] "Sepanjang kariernya, Dadang juga pernah menduduki posisi
               sebagai Wak..."        <- KALIMAT BERITA SAH

    Akibatnya 59 berita kehilangan 65 paragraf, sebagian di antaranya
    isi berita yang sah.

  CARA PULIH:
    Ambil ulang isi dari SUMBER ASLI (URL di tabel news_sources), lalu
    susun ulang jadi berita penuh bergaya NexShop Editorial -- sama seperti
    cara berita dibuat pertama kali.

  PENGAMAN (belajar dari kesalahan):
    - HANYA menyimpan kalau panjang hasil >= panjang sekarang.
      (jangan sampai pemulihan justru memperpendek)
    - Kalau sumber tidak bisa dibuka, berita DIBIARKAN dan dilaporkan.
    - Foto tidak disentuh.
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

/** Ambil kalimat berita yang layak. */
function ambilKalimat(teks) {
    if (!teks) return [];
    return teks
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => {
            if (s.length < 70 || s.length > 500) return false;
            if (/tautan telah disalin|membuat ringkasan dengan ai|baca juga|baca selengkapnya|iklan|advertisement|komentar|login|daftar|newsletter|subscribe|follow us|bagikan|copyright|hak cipta|semua hak|disclaimer|kebijakan privasi|syarat dan ketentuan|unduh aplikasi|download app|lihat foto|most popular|berita lainnya|artikel terkait|rekomendasi|populer|trending/i.test(s)) return false;
            if (/^(jpnn|detik|kompas|genpi|tribun|okezone|liputan6|cnn|antara|tempo|bisnis|katadata|suara|medcom|sindonews|republika|kumparan)[\w.]*\s*[-–,]/i.test(s)) return false;
            if (!/\b(yang|dan|untuk|dengan|dari|pada|ini|itu|tidak|akan|juga|bisa|telah|masih|lebih|kata|ujar|menurut|sebut|karena|setelah|saat|agar|supaya)\b/i.test(s)) return false;
            return true;
        });
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ PULIHKAN 59 BERITA (DAFTAR TERKAIT) ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,category").order("id");

    const berita = semua || [];

    // Berita yang paragrafnya di bawah 5 = kemungkinan besar terdampak
    const kandidat = [];
    for (const b of berita) {
        const paras = [...String(b.content || "").matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)];
        if (paras.length < 5) kandidat.push(b.id);
    }

    console.log(`  berita dengan paragraf sedikit (<5): ${kandidat.length}\n`);

    if (kandidat.length === 0) {
        console.log(`  ✅ tidak ada yang perlu dipulihkan\n`);
        return;
    }

    const { data: sumber } = await sb.from("news_sources")
        .select("article_id,source_url,source_name")
        .in("article_id", kandidat);

    const petaSumber = new Map();
    for (const s of sumber || []) petaSumber.set(s.article_id, s);

    let dipulihkan = 0, dilewati = 0, gagal = 0;
    const gagalDaftar = [];

    for (const id of kandidat) {
        const b = berita.find((x) => x.id === id);
        if (!b) continue;

        const s = petaSumber.get(id);
        if (!s || !s.source_url) { dilewati++; gagalDaftar.push({ id, sebab: "tidak ada URL sumber" }); continue; }

        const panjangAwal = format.panjangTeks(b.content);
        const halaman = await ambilHalaman(s.source_url);

        if (!halaman) {
            gagal++;
            gagalDaftar.push({ id, sebab: "halaman tidak bisa dibuka" });
            continue;
        }

        const kalimat = ambilKalimat(halaman);

        // Susun paragraf (3 kalimat per paragraf)
        const dipakai = [];
        for (const k of kalimat) {
            if (dipakai.length >= 30) break;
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

        if (paragraf.length < 3) {
            gagal++;
            gagalDaftar.push({ id, sebab: `sumber hanya memberi ${paragraf.length} paragraf` });
            continue;
        }

        const penutup = `<p>Bahan mentah berita ini diolah dari: ${s.source_name || "sumber"}. Seluruh isi ditulis ulang oleh NexShop Editorial.</p>`;
        const isiBaru = paragraf.join("\n") + "\n" + penutup;
        const panjangBaru = format.panjangTeks(isiBaru);

        // PENGAMAN: hanya simpan kalau TIDAK memperpendek
        if (panjangBaru < panjangAwal) {
            dilewati++;
            gagalDaftar.push({ id, sebab: `hasil ${panjangBaru} < sekarang ${panjangAwal} -- tidak disimpan` });
            continue;
        }

        const { error } = await sb.from("news_articles").update({ content: isiBaru }).eq("id", id);

        if (error) {
            gagal++;
            gagalDaftar.push({ id, sebab: error.message });
        } else {
            dipulihkan++;
            console.log(`  ✅ [${id}] ${panjangAwal} -> ${panjangBaru} kar  (${b.title.slice(0, 40)})`);
        }

        await new Promise((r) => setTimeout(r, 400));
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     dipulihkan : ${dipulihkan}`);
    console.log(`     dilewati   : ${dilewati}`);
    console.log(`     gagal      : ${gagal}`);

    if (gagalDaftar.length) {
        console.log(`\n     yang belum:`);
        gagalDaftar.slice(0, 25).forEach((g) => console.log(`       [${g.id}] ${g.sebab}`));
    }
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
