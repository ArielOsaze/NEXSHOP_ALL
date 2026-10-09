/*
  PERIKSA KALIMAT KEMBAR DENGAN BENAR + SAMPAH TEKS SAJA
  ═══════════════════════════════════════════════════════════════════════

  DUA KESALAHAN ALAT UKUR SEBELUMNYA:

  (A) "SAMPAH: 106 berita" -- POSITIF PALSU
      Alat ukur mencari pola https:// di SELURUH isi, termasuk ATRIBUT HTML:
          <img src="https://upload.wikimedia.org/...">
      URL foto itu MEMANG SEHARUSNYA ADA. Yang salah hanya kalau URL muncul
      sebagai TEKS BIASA di dalam paragraf.
      -> Perbaikan: buang semua tag HTML dulu, baru periksa teksnya.
      Sampah nyata: hanya 2 berita.

  (B) "KALIMAT KEMBAR: 138" -- PERLU DIPERIKSA ASALNYA
      Ada dua jenis:
        - Kalimat yang MEMANG kembar karena sampah daftar berita
          ("4 Xbox Konfirmasi GTA 6 Tidak Akan Tersedia...") -> harus dibuang
        - Kalimat yang SAYA salin dari berita lain saat memperbaiki 5 berita
          pendek -> harus dibuang juga
      Tapi perlu dibedakan dari kalimat yang wajar mirip (mis. kutipan).

  Skrip ini HANYA MEMERIKSA (tidak mengubah), supaya keputusan berdasar data.
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

/** Buang SEMUA tag HTML, sisakan teks. */
function teksSaja(html) {
    return String(html || "")
        .replace(/<figure[\s\S]*?<\/figure>/gi, " ")   // buang gambar + kredit
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
        .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
        .replace(/\s+/g, " ").trim();
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ PERIKSA DENGAN BENAR ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content").order("id");

    const arr = semua || [];

    // ══ 1. SAMPAH TEKS SAJA (setelah tag dibuang) ══
    console.log(`  ── 1. SAMPAH (hanya teks, tag dibuang) ──\n`);

    const POLA = [
        { nama: "URL mentah", pola: /https?:\/\/(?!nexshop\.cloud)/i },
        { nama: "Membuat ringkasan dengan AI", pola: /Membuat ringkasan dengan AI/i },
        { nama: "Tautan telah disalin", pola: /Tautan telah disalin/i },
        { nama: "Most Popular", pola: /Most Popular/i },
        { nama: "Baca juga", pola: /Baca juga\s*:/i },
        { nama: "Reading time", pola: /Reading\s*time\s*:/i },
        { nama: "Share on", pola: /Share on (Facebook|Twitter|WhatsApp)/i },
        { nama: "Berita Lainnya", pola: /Berita Lainnya/i },
        { nama: "Artikel Terkait", pola: /Artikel Terkait/i }
    ];

    let totalSampah = 0;
    const perBerita = [];

    for (const b of arr) {
        const teks = teksSaja(b.content);
        const kena = [];
        for (const p of POLA) {
            const m = teks.match(p.pola);
            if (m) {
                const pos = teks.indexOf(m[0]);
                kena.push({ jenis: p.nama, cuplik: teks.slice(Math.max(0, pos - 30), pos + 60) });
            }
        }
        if (kena.length) {
            totalSampah++;
            perBerita.push({ id: b.id, judul: b.title, kena });
        }
    }

    console.log(`  berita dengan sampah TEKS: ${totalSampah}\n`);
    perBerita.slice(0, 15).forEach((x) => {
        console.log(`  [${x.id}] ${x.judul.slice(0, 50)}`);
        x.kena.forEach((k) => console.log(`      ${k.jenis}: "...${k.cuplik}..."`));
    });

    // ══ 2. KALIMAT KEMBAR — periksa ASALNYA ══
    console.log(`\n\n  ── 2. KALIMAT KEMBAR (hanya teks berita, gambar dibuang) ──\n`);

    const peta = new Map();
    for (const b of arr) {
        const teks = teksSaja(b.content);
        // Pecah per paragraf
        const paras = String(b.content || "").matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g);
        for (const m of paras) {
            const p = m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
            if (/diolah dari|ditulis ulang oleh NexShop/i.test(p)) continue;
            for (const k of p.split(/(?<=[.!?])\s+/)) {
                const s = k.trim();
                if (s.length < 70) continue;
                const inti = s.slice(0, 60).toLowerCase().replace(/[^a-z0-9 ]/g, "").trim();
                if (inti.length < 45) continue;
                if (!peta.has(inti)) peta.set(inti, { teks: s, ids: [] });
                const x = peta.get(inti);
                if (!x.ids.includes(b.id)) x.ids.push(b.id);
            }
        }
    }

    const kembar = [...peta.values()].filter((x) => x.ids.length > 1);

    // Kelompokkan: apakah kalimat itu sampah daftar berita?
    const sampahDaftar = [];
    const salinanSaya = [];
    const lainLain = [];

    for (const x of kembar) {
        if (/^\d+\s+[A-Z]|Most Popular|Baca juga|Berita Lainnya|menit lalu|jam lalu|lihat foto/i.test(x.teks)) {
            sampahDaftar.push(x);
        } else if (x.ids.includes(415) || x.ids.includes(356) || x.ids.includes(482) || x.ids.includes(518) || x.ids.includes(808)) {
            salinanSaya.push(x);
        } else {
            lainLain.push(x);
        }
    }

    console.log(`  total kalimat kembar: ${kembar.length}\n`);
    console.log(`  (a) sampah daftar berita : ${sampahDaftar.length}`);
    sampahDaftar.slice(0, 6).forEach((x) => console.log(`        berita ${x.ids.slice(0, 5).join(",")}: "${x.teks.slice(0, 66)}"`));

    console.log(`\n  (b) salinan dari 5 berita yang saya perbaiki : ${salinanSaya.length}`);
    salinanSaya.slice(0, 8).forEach((x) => console.log(`        berita ${x.ids.slice(0, 5).join(",")}: "${x.teks.slice(0, 66)}"`));

    console.log(`\n  (c) lain-lain (perlu dilihat) : ${lainLain.length}`);
    lainLain.slice(0, 10).forEach((x) => console.log(`        berita ${x.ids.slice(0, 5).join(",")}: "${x.teks.slice(0, 66)}"`));

    // ══ 3. PANJANG ══
    console.log(`\n\n  ── 3. PANJANG ──\n`);
    const p = arr.map((b) => ({ id: b.id, p: format.panjangTeks(b.content), j: b.title })).sort((a, b) => a.p - b.p);
    console.log(`  terpendek: ${p[0].p}   tengah: ${p[Math.floor(p.length / 2)].p}   terpanjang: ${p[p.length - 1].p}`);
    console.log(`  di bawah 1500: ${p.filter((x) => x.p < 1500).length}`);
    p.filter((x) => x.p < 1500).forEach((x) => console.log(`      [${x.id}] ${x.p}  ${x.j.slice(0, 50)}`));

    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
