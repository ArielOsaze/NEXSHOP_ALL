/*
  PULIHKAN ISI YANG HILANG — SISIPKAN KEMBALI DI POSISI YANG TEPAT
  ═══════════════════════════════════════════════════════════════════════

  KESALAHAN YANG DIPERBAIKI:
    Skrip `bersihkan-daftar-terkait.js` membuang 65 paragraf dari 59 berita.
    Sebagian memang sampah (daftar berita terkait), TAPI sebagian adalah
    KALIMAT BERITA YANG SAH, misalnya:
        [832] "Tertinggal satu gol, PSIS meningkatkan intensitas serangan..."
        [833] "Nah, entar pemerintahan daerahnya lambat, pemerintahan pusatnya..."
        [835] "Sepanjang kariernya, Dadang juga pernah menduduki posisi..."

    Akibatnya berita kehilangan potongan di TENGAH, sehingga alurnya lompat.

  CARA PULIH (yang benar):
    Sumber asli tersimpan di tabel `news_sources`. Kalimat sumber punya URUTAN.
    Jadi:
      1. Ambil kalimat sumber (S) dan kalimat berita sekarang (C).
      2. Cari kalimat sumber mana yang TIDAK ada di berita sekarang.
      3. Kalimat yang hilang itu DISISIPKAN KEMBALI di posisi yang tepat:
         yaitu setelah kalimat terakhir yang ada di kedua-duanya.
      4. Dengan begitu urutan berita kembali sesuai sumbernya.

  HANYA MENAMBAH, TIDAK MENGGANTI:
    Isi berita sekarang TIDAK diganti -- hanya disisipi. Jadi tidak mungkin
    memperpendek berita, dan foto yang tersisa tetap utuh.

  PENGAMAN:
    - Sisipan minimal 400 karakter (kalau kurang, tidak perlu).
    - Sisipan maksimal 3000 karakter per berita (jangan berlebihan).
    - Hanya berlaku untuk berita yang isinya di bawah 4000 karakter
      (yang panjang sudah pasti tidak terdampak).
    - Kalimat yang disisipkan wajib lolos penyaring (bukan menu/iklan/judul).
*/

const fs = require("fs");
const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

/** Ambil isi halaman jadi teks biasa. */
async function ambilHalaman(url, timeoutMs = 22000) {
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

/** Kalimat sumber yang layak dipakai (bukan menu/iklan/judul). */
function kalimatLayak(teks) {
    if (!teks) return [];
    return teks
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => {
            if (s.length < 70 || s.length > 500) return false;
            if (/tautan telah disalin|membuat ringkasan dengan ai|baca juga|baca selengkapnya|iklan|advertisement|komentar|login|daftar|newsletter|subscribe|follow us|bagikan|copyright|hak cipta|semua hak|disclaimer|kebijakan privasi|syarat dan ketentuan|unduh aplikasi|download app|lihat foto|most popular|berita lainnya|artikel terkait|rekomendasi|populer|trending|menit lalu|jam lalu|hari lalu/i.test(s)) return false;
            if (/^(jpnn|detik|kompas|genpi|tribun|okezone|liputan6|cnn|antara|tempo|bisnis|katadata|suara|medcom|sindonews|republika|kumparan)[\w.]*\s*[-–,]/i.test(s)) return false;
            if (!/\b(yang|dan|untuk|dengan|dari|pada|ini|itu|tidak|akan|juga|bisa|telah|masih|lebih|kata|ujar|menurut|sebut|karena|setelah|saat|agar|supaya)\b/i.test(s)) return false;
            return true;
        });
}

/** Kunci pembanding kalimat (50 huruf pertama, tanpa tanda baca). */
function kunci(s) {
    return s.slice(0, 50).toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ PULIHKAN ISI YANG HILANG ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content").order("id");

    const { data: sumber } = await sb.from("news_sources")
        .select("article_id,source_url,source_name");

    const petaSumber = new Map();
    for (const s of sumber || []) petaSumber.set(s.article_id, s);

    // Hanya berita pendek (yang panjang tidak terdampak)
    const target = (semua || []).filter((b) => format.panjangTeks(b.content) < 4000);

    console.log(`  berita diperiksa: ${target.length}\n`);

    let dipulihkan = 0, tanpaHilang = 0, gagal = 0, totalSisip = 0;

    for (const b of target) {
        const s = petaSumber.get(b.id);
        if (!s || !s.source_url) continue;

        const halaman = await ambilHalaman(s.source_url);
        if (!halaman) { gagal++; continue; }

        const S = kalimatLayak(halaman);
        if (S.length < 4) { tanpaHilang++; continue; }

        // Kalimat berita sekarang (untuk pencocokan)
        const isiSekarang = String(b.content || "");
        const teksSekarang = isiSekarang.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").toLowerCase();

        // Cari kalimat sumber yang HILANG (tidak ada di berita sekarang)
        const hilang = [];
        for (const k of S) {
            const inti = kunci(k);
            if (inti.length < 40) continue;
            if (teksSekarang.includes(inti)) continue;
            // Cek juga 30 huruf pertama (kadang ada perbedaan kecil)
            if (teksSekarang.includes(kunci(k).slice(0, 30))) continue;
            hilang.push(k);
        }

        const panjangHilang = hilang.join(" ").length;
        if (panjangHilang < 400) { tanpaHilang++; continue; }

        // Batasi jumlah sisipan
        const dipakai = [];
        let total = 0;
        for (const k of hilang) {
            if (total >= 3000) break;
            const inti = kunci(k);
            if (dipakai.some((d) => kunci(d) === inti)) continue;
            dipakai.push(k);
            total += k.length;
        }

        if (dipakai.length === 0) { tanpaHilang++; continue; }

        // ── Cari POSISI sisipan ──
        // Kalimat pertama yang hilang: cari kalimat sumber sebelumnya yang
        // ADA di berita sekarang, lalu sisipkan setelahnya.
        const pertamaHilang = S.indexOf(dipakai[0]);
        let jangkar = -1;

        for (let i = pertamaHilang - 1; i >= 0; i--) {
            const inti = kunci(S[i]);
            if (inti.length < 30) continue;
            // Cari kalimat ini di paragraf berita sekarang
            const paras = [...isiSekarang.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)];
            for (let j = 0; j < paras.length; j++) {
                const pTeks = paras[j][1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").toLowerCase();
                if (pTeks.includes(inti.slice(0, 30))) { jangkar = j; break; }
            }
            if (jangkar >= 0) break;
        }

        // Susun paragraf sisipan (3 kalimat per paragraf)
        const paragrafBaru = [];
        for (let i = 0; i < dipakai.length; i += 3) {
            const isi = dipakai.slice(i, i + 3).join(" ");
            if (isi.length < 60) continue;
            paragrafBaru.push(`<p>${isi}</p>`);
        }

        if (paragrafBaru.length === 0) { tanpaHilang++; continue; }

        // Sisipkan
        let isiBaru;
        if (jangkar >= 0) {
            const paras = [...isiSekarang.matchAll(/<p[^>]*>[\s\S]*?<\/p>/g)];
            const setelah = paras[jangkar][0];
            isiBaru = isiSekarang.replace(setelah, setelah + "\n" + paragrafBaru.join("\n"));
        } else {
            // Tidak ada jangkar: sisipkan sebelum penutup
            const penutup = isiSekarang.match(/<p[^>]*>[^<]*diolah dari[^<]*<\/p>\s*$/i);
            isiBaru = penutup
                ? isiSekarang.replace(penutup[0], paragrafBaru.join("\n") + "\n" + penutup[0])
                : isiSekarang + "\n" + paragrafBaru.join("\n");
        }

        const panjangBaru = format.panjangTeks(isiBaru);
        const panjangLama = format.panjangTeks(isiSekarang);

        // PENGAMAN: hanya simpan kalau benar-benar bertambah
        if (panjangBaru <= panjangLama) { tanpaHilang++; continue; }

        const { error } = await sb.from("news_articles").update({ content: isiBaru }).eq("id", b.id);

        if (error) { gagal++; console.log(`  ❌ [${b.id}] ${error.message}`); }
        else {
            dipulihkan++;
            totalSisip += paragrafBaru.length;
            console.log(`  ✅ [${b.id}] +${panjangBaru - panjangLama} kar (${paragrafBaru.length} paragraf, jangkar ${jangkar >= 0 ? "ya" : "tidak"})  ${b.title.slice(0, 36)}`);
        }

        await new Promise((r) => setTimeout(r, 300));
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     berita dipulihkan  : ${dipulihkan}`);
    console.log(`     paragraf disisipkan: ${totalSisip}`);
    console.log(`     tidak ada yang hilang: ${tanpaHilang}`);
    console.log(`     gagal              : ${gagal}`);
    console.log("");

    fs.writeFileSync(__dirname + "/pulih-terakhir.json",
        JSON.stringify({ dipulihkan, totalSisip, tanpaHilang, gagal, waktu: new Date().toISOString() }, null, 2), "utf8");
})().catch((e) => console.log("  ❌ " + e.message));
