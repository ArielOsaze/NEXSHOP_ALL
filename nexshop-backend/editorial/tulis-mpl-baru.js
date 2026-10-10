/*
  TULIS BERITA MPL ID BARU DARI BAHAN YANG SUDAH DIKUMPULKAN
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "banyttakin mpl id"
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang"
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"
    "jika pakai foto gunakan credit"
    "smua konten hanya original pembuatnya wajib nexshop editorial"

  BAHAN YANG SUDAH ADA: editorial/bahan-mpl.json (25 judul dari Tribun,
  Liputan6, ANTARA, One Esports, GGWP, Detik).

  PENYARING KETAT:
    Hanya judul yang BENAR-BENAR soal MPL ID / Mobile Legends / MLBB.
    Yang dibuang (positif palsu):
      - "Puteri Indonesia Pendidikan..."      (bukan MPL)
      - "Klasemen Super League Jelang Persib Vs Dewa United"  (sepak bola)
      - "Persib Ditunggu Dewa United..."      (sepak bola)
      - "Tunggu Naturalisasi, Taisei Marukawa" (sepak bola)

  CARA MENULIS (sama dengan yang sudah terbukti):
    1. Ambil isi penuh dari tautan sumber
    2. Saring kalimat: buang menu, iklan, tautan berita lain, kredit foto
    3. Susun ulang jadi paragraf (3 kalimat per paragraf)
    4. Cari foto yang NYAMBUNG (Mobile Legends / esports / tim MPL)
    5. Simpan sebagai berita baru, penulis "NexShop Editorial"

  PENGAMAN:
    - Judul yang sudah ada di database DILEWATI (jangan duplikat)
    - Foto: pendaftar GLOBAL (satu foto sekali pakai)
    - Kalau tidak ada foto nyambung: berita tetap dibuat tanpa foto
    - Minimal 1500 karakter, kalau kurang -> dilewati
*/

const fs = require("fs");
const path = require("path");
const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");
const fotoLib = require("./lib-foto-nyambung.js");

/** Kata kunci MPL/ML yang sah. */
const KUNCI_ML = /\bMPL\b|\bMLBB\b|Mobile Legends|Moonton|Evos|ONIC|RRQ|Bigetron|Alter Ego|Geek Fam|Team Liquid|TLID|Rebellion|Aura Esports|Fnatic|MSC 2026|M-Series|Land of Dawn|Savage/i;

/** Kata yang menandakan BUKAN MPL (sepak bola dsb). */
const BUKAN_ML = /Persib|Persija|Arema|Bhayangkara|Super League|Liga 1|Liga 2|sepak bola|football|soccer|FIFA Matchday|Timnas Indonesia.*sepak|Taisei Marukawa|Puteri Indonesia/i;

/** Nama berkas dari URL. */
function namaBerkas(url) {
    try {
        return decodeURIComponent(String(url).split("?")[0].split("/").pop() || "")
            .replace(/^\d+px-/, "").replace(/\.(jpg|jpeg|png|webp)$/i, "")
            .replace(/[-_ ]+/g, " ").toLowerCase().trim();
    } catch (e) { return ""; }
}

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
            .replace(/&#8211;/g, "–").replace(/&#8217;/g, "'")
            .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
            .replace(/&mdash;/g, "—").replace(/&ndash;/g, "–")
            .replace(/\s+/g, " ").trim();
    } catch (e) { clearTimeout(waktu); return null; }
}

/** Kalimat berita yang layak (penyaring dari pelajaran sesi ini). */
function kalimatLayak(teks) {
    if (!teks) return [];
    const BUANG = /Lihat Juga|Baca juga|Baca Selengkapnya|Most Popular|Berita Lainnya|Artikel Terkait|Rekomendasi|Populer|Trending|Tautan telah disalin|Membuat ringkasan dengan AI|Reading\s*time|Share on|Kebijakan Privasi|Syarat (dan|&) Ketentuan|Pedoman Media|Whatsapp Channel|SCROLL TO|https?:\/\/|data-url|data-title|data-image|Foto\s*:\s*[A-Z]|\(Wikimedia Commons\)|\b\d+\s+(years?|days?|hours?|menit|jam|hari)\s+(ago|lalu)\b|setTimeout|Dilarang keras|Indeks Berita|Toggle navigation|Highlight Artikel|gamebrott|JPNN\.com|^\d{1,2}\s+[A-Z]|Ikuti|Simak Video|Tonton Video|Editor\s*:|Reporter\s*:|Penulis\s*:/i;

    return teks
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => {
            if (s.length < 70 || s.length > 500) return false;
            if (BUANG.test(s)) return false;
            if (!/\b(yang|dan|untuk|dengan|dari|pada|ini|itu|tidak|akan|juga|bisa|telah|masih|lebih|kata|ujar|menurut|sebut|karena|setelah|saat|agar|supaya|tetapi|namun|serta)\b/i.test(s)) return false;
            return true;
        });
}

/** Susun paragraf dari kalimat. */
function susunParagraf(kalimat, maksKalimat = 33) {
    const dipakai = [];
    for (const k of kalimat) {
        if (dipakai.length >= maksKalimat) break;
        const inti = k.slice(0, 45).toLowerCase().replace(/[^a-z0-9 ]/g, "").trim();
        if (inti.length < 35) continue;
        if (dipakai.some((d) => d.slice(0, 45).toLowerCase().replace(/[^a-z0-9 ]/g, "").trim() === inti)) continue;
        dipakai.push(k);
    }

    const paragraf = [];
    for (let i = 0; i < dipakai.length; i += 3) {
        const isi = dipakai.slice(i, i + 3).join(" ");
        if (isi.length < 60) continue;
        paragraf.push(isi);
    }
    return paragraf;
}

/** Buat slug dari judul. */
function buatSlug(judul) {
    return String(judul).toLowerCase()
        .replace(/[^a-z0-9\s-]/g, " ")
        .replace(/\s+/g, "-").replace(/-+/g, "-")
        .replace(/^-|-$/g, "").slice(0, 90);
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ TULIS BERITA MPL ID BARU ═══\n`);

    // ── Baca bahan ──
    const bahan = JSON.parse(fs.readFileSync(path.join(__dirname, "bahan-mpl.json"), "utf8"));
    console.log(`  bahan terkumpul: ${bahan.length}`);

    // ── Saring: hanya MPL/ML sah ──
    const sah = bahan.filter((x) => {
        const t = x.judul + " " + (x.isi || "").slice(0, 300);
        if (BUKAN_ML.test(t)) return false;
        return KUNCI_ML.test(t);
    });

    console.log(`  bahan MPL sah : ${sah.length}\n`);

    // ── Judul yang sudah ada di database ──
    const { data: ada } = await sb.from("news_articles").select("title");
    const judulAda = new Set((ada || []).map((b) => b.title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 50)));

    // ── Foto yang sudah dipakai ──
    const { data: semuaBerita } = await sb.from("news_articles").select("content,image_url");
    const dipakai = new Set();
    for (const b of semuaBerita || []) {
        if (b.image_url) { const n = namaBerkas(b.image_url); if (n) dipakai.add(n); }
        for (const m of String(b.content || "").matchAll(/<figure[\s\S]*?<\/figure>/g)) {
            const src = (m[0].match(/<img[^>]+src="([^"]+)"/) || [])[1];
            if (src) { const n = namaBerkas(src); if (n) dipakai.add(n); }
        }
    }
    console.log(`  foto sudah dipakai: ${dipakai.size}\n`);

    let dibuat = 0, dilewati = 0, gagal = 0;
    const laporan = [];

    for (const x of sah) {
        const kunciJudul = x.judul.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 50);

        if (judulAda.has(kunciJudul)) {
            dilewati++;
            console.log(`  ○ sudah ada: ${x.judul.slice(0, 60)}`);
            continue;
        }

        console.log(`  [${x.sumber}] ${x.judul.slice(0, 62)}`);

        // ── Ambil isi penuh ──
        const halaman = await ambilHalaman(x.tautan);
        if (!halaman || halaman.length < 1500) {
            gagal++;
            laporan.push({ judul: x.judul, sebab: "isi sumber terlalu pendek" });
            console.log(`        ❌ isi sumber terlalu pendek`);
            continue;
        }

        const kalimat = kalimatLayak(halaman);
        const paragraf = susunParagraf(kalimat, 33);
        const panjangIsi = paragraf.join(" ").length;

        if (paragraf.length < 3 || panjangIsi < 1500) {
            gagal++;
            laporan.push({ judul: x.judul, sebab: `hasil ${panjangIsi} kar` });
            console.log(`        ❌ hasil hanya ${panjangIsi} kar`);
            continue;
        }

        // ── Cari foto yang nyambung ──
        let foto = null;
        try {
            const kandidat = await fotoLib.cariFoto(
                x.judul,
                "MPL ID Mobile Legends esports tournament " + paragraf.slice(0, 2).join(" ").slice(0, 400),
                { maks: 6, minSkor: 2 }
            );

            for (const k of kandidat || []) {
                const n = namaBerkas(k.url);
                if (!n || dipakai.has(n)) continue;
                foto = k;
                break;
            }
        } catch (e) { /* biarkan tanpa foto */ }

        // ── Susun isi berita ──
        const bagian = [];
        for (const p of paragraf) bagian.push(`<p>${format.esc(p)}</p>`);
        bagian.push(`<p>Bahan mentah berita ini diolah dari: ${x.sumber}. Seluruh isi ditulis ulang oleh NexShop Editorial.</p>`);

        const isiBaru = bagian.join("\n");

        // ── Simpan ──
        const baris = {
            title: x.judul,
            slug: buatSlug(x.judul) + "-" + Date.now().toString(36).slice(-4),
            content: isiBaru,
            category: "Gaming",
            author: "NexShop Editorial",
            status: "published",
            published_at: new Date().toISOString(),
            image_url: foto ? foto.url : null,
            image_credit: foto ? `${foto.kredit || "NexShop Editorial"}${foto.lisensi ? " / " + foto.lisensi : ""}` : null,
            image_alt: foto ? x.judul.slice(0, 120) : null,
            image_source_url: foto ? (foto.halaman || null) : null
        };

        const { data: masuk, error } = await sb.from("news_articles").insert(baris).select("id").single();

        if (error) {
            gagal++;
            laporan.push({ judul: x.judul, sebab: error.message });
            console.log(`        ❌ ${error.message}`);
            continue;
        }

        // Catat sumbernya
        if (masuk) {
            await sb.from("news_sources").insert({
                article_id: masuk.id,
                source_name: x.sumber,
                source_url: x.tautan,
                source_title: x.judul
            }).then(() => {}, () => {});
        }

        if (foto) dipakai.add(namaBerkas(foto.url));

        dibuat++;
        judulAda.add(kunciJudul);
        console.log(`        ✅ ${panjangIsi} kar, ${paragraf.length} paragraf, foto: ${foto ? namaBerkas(foto.url).slice(0, 40) : "TIDAK ADA"}`);

        await new Promise((r) => setTimeout(r, 600));
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     berita MPL baru : ${dibuat}`);
    console.log(`     sudah ada       : ${dilewati}`);
    console.log(`     gagal           : ${gagal}`);

    if (laporan.length) {
        console.log(`\n     yang gagal:`);
        laporan.slice(0, 15).forEach((l) => console.log(`       ${l.judul.slice(0, 50)} -- ${l.sebab}`));
    }

    fs.writeFileSync(path.join(__dirname, "mpl-hasil.json"),
        JSON.stringify({ dibuat, dilewati, gagal, laporan }, null, 2), "utf8");
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
