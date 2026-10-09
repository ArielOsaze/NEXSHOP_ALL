/*
  LENGKAPI KREDIT 5 FOTO SISIPAN + PERPANJANG 6 BERITA PENDEK
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "jika pakai foto gunakan credit"
    "isinya jgn cuma ringkasan tpbnr bnr real berita yg panjang"

  MASALAH 1 — 5 FOTO SISIPAN TANPA KREDIT:
    Foto-foto ini tidak punya <figcaption>:
        [178] [324] [325] [330] [394]
    Kreditnya diambil dari halaman Wikimedia Commons berdasarkan nama
    berkasnya (pemilik + lisensi). Itu sumber yang SAH -- bukan karangan.

  MASALAH 2 — 6 BERITA DI BAWAH 1500 KARAKTER:
        [799] 1286   [790] 1356   [779] 1384
        [747] 1457   [760] 1468   [380] 1482
    Isi ditambah dari halaman SUMBER ASLI berita itu sendiri
    (URL tersimpan di news_sources) -- bukan dari berita lain.
    Ini pelajaran dari kesalahan sebelumnya: menyalin dari berita lain
    menyebabkan KONTAMINASI (berita saham memuat kalimat tentang Grab).
*/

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
            .replace(/<[^>]+>/g, " ")
            .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
            .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
            .replace(/&mdash;/g, "—").replace(/&ndash;/g, "–")
            .replace(/\s+/g, " ").trim();
    } catch (e) { clearTimeout(waktu); return null; }
}

/** Ambil kredit foto dari Wikimedia Commons. */
async function kreditWikimedia(namaBerkas) {
    try {
        const url = "https://commons.wikimedia.org/w/api.php?" + new URLSearchParams({
            action: "query", format: "json",
            titles: "File:" + namaBerkas,
            prop: "imageinfo", iiprop: "extmetadata"
        }).toString();

        const kendali = new AbortController();
        const waktu = setTimeout(() => kendali.abort(), 15000);
        const r = await fetch(url, { signal: kendali.signal, headers: { "User-Agent": "NexShop/1.0" } });
        clearTimeout(waktu);
        if (!r.ok) return null;

        const d = await r.json();
        const halaman = d.query && d.query.pages;
        if (!halaman) return null;

        for (const p of Object.values(halaman)) {
            const info = p.imageinfo && p.imageinfo[0];
            if (!info) continue;
            const em = info.extmetadata || {};
            const pemilik = ((em.Artist && em.Artist.value) || "").replace(/<[^>]+>/g, "").trim();
            const lisensi = (em.LicenseShortName && em.LicenseShortName.value) || "";
            if (!pemilik) continue;
            return { pemilik: pemilik.slice(0, 80), lisensi: lisensi.slice(0, 40) };
        }
        return null;
    } catch (e) { return null; }
}

/** Nama berkas dari URL foto. */
function namaBerkas(url) {
    try {
        return decodeURIComponent(String(url).split("?")[0].split("/").pop() || "").replace(/^\d+px-/, "");
    } catch (e) { return ""; }
}

/** Kalimat sumber yang layak (penyaring dari pelajaran sesi ini). */
function kalimatLayak(teks) {
    if (!teks) return [];
    const BUANG = /Lihat Juga|Baca juga|Most Popular|Berita Lainnya|Artikel Terkait|Tautan telah disalin|Membuat ringkasan dengan AI|Reading\s*time|Share on|Kebijakan Privasi|Syarat (dan|&) Ketentuan|Pedoman Media|Whatsapp Channel|SCROLL TO|https?:\/\/|Foto\s*:\s*[A-Z]|\(Wikimedia Commons\)|\b\d+\s+(years?|days?|hours?|menit|jam|hari)\s+(ago|lalu)\b/i;

    return teks
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => {
            if (s.length < 70 || s.length > 500) return false;
            if (BUANG.test(s)) return false;
            if (/^\d{1,2}\s+[A-Z]/.test(s)) return false;
            if (!/\b(yang|dan|untuk|dengan|dari|pada|ini|itu|tidak|akan|juga|bisa|telah|masih|lebih|kata|ujar|menurut|sebut|karena|setelah|saat|agar|supaya|tetapi|namun|serta)\b/i.test(s)) return false;
            return true;
        });
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ KREDIT FOTO + PERPANJANG BERITA ═══\n`);

    // ══ 1. LENGKAPI KREDIT FOTO SISIPAN ══
    console.log(`  ── 1. Foto sisipan tanpa kredit ──\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,image_url,image_credit").order("id");

    let kreditDitambah = 0;

    for (const b of semua || []) {
        const isi = String(b.content || "");
        const figs = [...isi.matchAll(/<figure[\s\S]*?<\/figure>/g)].map((m) => m[0]);
        let baru = isi;
        let ubah = 0;

        for (const f of figs) {
            const cap = (f.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/) || [])[1] || "";
            if (cap.replace(/<[^>]+>/g, "").trim().length >= 5) continue;

            const src = (f.match(/<img[^>]+src="([^"]+)"/) || [])[1];
            if (!src) continue;

            const nama = namaBerkas(src);
            const k = await kreditWikimedia(nama);

            if (!k) { console.log(`  ⚠️  [${b.id}] kredit tidak ketemu untuk ${nama.slice(0, 44)}`); continue; }

            const capBaru = `<figcaption>Foto: ${k.pemilik}${k.lisensi ? " / " + k.lisensi : ""} (Wikimedia Commons)</figcaption>`;
            const fBaru = /<\/figcaption>/.test(f) ? f.replace(/<figcaption[\s\S]*?<\/figcaption>/, capBaru) : f.replace(/<\/figure>/, capBaru + "</figure>");

            baru = baru.split(f).join(fBaru);
            ubah++;
            kreditDitambah++;
            console.log(`  ✅ [${b.id}] kredit: ${k.pemilik.slice(0, 40)}${k.lisensi ? " / " + k.lisensi : ""}`);
            await new Promise((r) => setTimeout(r, 500));
        }

        if (ubah > 0) {
            const { error } = await sb.from("news_articles").update({ content: baru }).eq("id", b.id);
            if (error) console.log(`  ❌ [${b.id}] ${error.message}`);
        }
    }

    console.log(`\n  kredit ditambahkan: ${kreditDitambah}\n`);

    // ══ 2. PERPANJANG 6 BERITA ══
    console.log(`  ── 2. Berita di bawah 1500 karakter ──\n`);

    const TARGET = [799, 790, 779, 747, 760, 380];

    const { data: sumber } = await sb.from("news_sources")
        .select("article_id,source_url,source_name").in("article_id", TARGET);

    const petaSumber = new Map();
    for (const s of sumber || []) petaSumber.set(s.article_id, s);

    let diperpanjang = 0, gagal = 0;

    for (const id of TARGET) {
        const b = (semua || []).find((x) => x.id === id);
        if (!b) continue;

        const panjangAwal = format.panjangTeks(b.content);
        const s = petaSumber.get(id);

        console.log(`  [${id}] ${panjangAwal} kar -- ${b.title.slice(0, 50)}`);

        if (!s || !s.source_url) { console.log(`        ❌ tidak ada URL sumber`); gagal++; continue; }

        const halaman = await ambilHalaman(s.source_url);
        if (!halaman) { console.log(`        ❌ halaman gagal dibuka`); gagal++; continue; }

        const kalimat = kalimatLayak(halaman);

        // Buang kalimat yang sudah ada di berita
        const sudah = String(b.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").toLowerCase();
        const baru = kalimat.filter((k) => {
            const inti = k.slice(0, 50).toLowerCase().replace(/[^a-z0-9 ]/g, "").trim();
            return inti.length >= 40 && !sudah.includes(inti);
        });

        const dipakai = [];
        let total = 0;
        for (const k of baru) {
            if (total >= 2500) break;
            const inti = k.slice(0, 45).toLowerCase();
            if (dipakai.some((d) => d.slice(0, 45).toLowerCase() === inti)) continue;
            dipakai.push(k);
            total += k.length;
        }

        if (dipakai.length < 2) { console.log(`        ❌ hanya ${dipakai.length} kalimat baru`); gagal++; continue; }

        const paragraf = [];
        for (let i = 0; i < dipakai.length; i += 3) {
            const isi = dipakai.slice(i, i + 3).join(" ");
            if (isi.length < 60) continue;
            paragraf.push(`<p>${format.esc(isi)}</p>`);
        }

        let isiBaru = String(b.content || "");
        const penutup = isiBaru.match(/<p[^>]*>[^<]*diolah dari[^<]*<\/p>\s*$/i);
        const tambahan = paragraf.join("\n");

        if (penutup) isiBaru = isiBaru.replace(penutup[0], tambahan + "\n" + penutup[0]);
        else isiBaru = isiBaru + "\n" + tambahan;

        const panjangAkhir = format.panjangTeks(isiBaru);

        if (panjangAkhir <= panjangAwal) { console.log(`        ⚠️  tidak bertambah`); gagal++; continue; }

        const { error } = await sb.from("news_articles").update({ content: isiBaru }).eq("id", id);
        if (error) { console.log(`        ❌ ${error.message}`); gagal++; }
        else {
            diperpanjang++;
            console.log(`        ✅ ${panjangAwal} -> ${panjangAkhir} kar (+${panjangAkhir - panjangAwal}), ${paragraf.length} paragraf dari sumber`);
        }
        console.log("");
        await new Promise((r) => setTimeout(r, 400));
    }

    console.log(`  ═══ HASIL ═══`);
    console.log(`     kredit ditambahkan : ${kreditDitambah}`);
    console.log(`     berita diperpanjang: ${diperpanjang}`);
    console.log(`     gagal              : ${gagal}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
