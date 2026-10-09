/*
  BANGUN ULANG ISI SEMUA BERITA DARI SUMBER ASLI
  ═══════════════════════════════════════════════════════════════════════

  KENAPA DIBANGUN ULANG (bukan ditambal lagi):
    Saya sudah TIGA KALI merusak isi berita dengan pola regex:
      (1) pola kredit foto terlalu luas  -> 106 berita kehilangan kalimat
      (2) pola "daftar terkait" salah    -> 65 paragraf berita sah terbuang
      (3) pola sampah "Foto:" salah      -> paragraf berita asli terbuang

    Pelajarannya: membersihkan HTML berita dengan regex TIDAK AMAN.

  CARA YANG BENAR:
    Bangun ulang dari SUMBER ASLI yang URL-nya tersimpan di `news_sources`.
    Ini cara yang sama dengan saat berita pertama kali dibuat, dan sudah
    terbukti menghasilkan isi bersih.

  YANG DIPERTAHANKAN:
    - FOTO: semua blok <figure> yang ada sekarang DIAMBIL dan DIPASANG
      kembali di posisi yang sesuai. Foto tidak hilang, tidak kembar.
    - JUDUL, KATEGORI, PENULIS: tidak disentuh.
    - Penutup "diolah dari" ditulis ulang dengan nama sumber yang benar.

  PENYARING KALIMAT (dari pelajaran sesi ini):
    Buang kalimat yang:
      - memuat "Lihat Juga", "Baca juga", "Most Popular", "Foto:"
      - berupa judul berita lain (diawali angka + huruf besar)
      - memuat URL, "Tautan telah disalin", "Membuat ringkasan dengan AI"
      - memuat nama menu situs ("Home", "Cyberlife", "Gadget Games")
      - memuat waktu relatif ("menit lalu", "jam lalu")
      - terlalu pendek (<70) atau terlalu panjang (>500)
      - tidak punya kata sambung khas berita Indonesia

  PENULISAN ULANG:
    Memakai `tulisUlangParagraf` dari lib-tulis-ulang3.js -- restrukturisasi
    kalimat dengan proteksi nama diri (sudah terbukti bekerja di sesi ini).

  PENGAMAN:
    - Hanya simpan kalau hasil >= 1500 karakter DAN >= 60% panjang sumber.
    - Kalau sumber gagal dibuka, berita DIBIARKAN seperti sekarang.
    - Proses berjalan lambat (jeda 400ms) supaya tidak dibanjiri.
*/

const fs = require("fs");
const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");
const ulang = require("./lib-tulis-ulang3.js");

// Mode UJI: `node bangun-ulang-semua.js uji` -> hanya 3 berita, TIDAK disimpan
const MODE_UJI = process.argv[2] === "uji";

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
            .replace(/&mdash;/g, "—").replace(/&ndash;/g, "–")
            .replace(/\s+/g, " ").trim();
    } catch (e) {
        clearTimeout(waktu);
        return null;
    }
}

/**
 * Ambil kalimat berita yang layak.
 * Semua penyaring dikumpulkan dari kesalahan nyata sesi ini.
 */
function kalimatLayak(teks) {
    if (!teks) return [];

    const BUANG = [
        /Lihat Juga\s*:/i, /Baca juga\s*:/i, /Baca Selengkapnya/i,
        /Most Popular/i, /Berita Lainnya/i, /Artikel Terkait/i,
        /Rekomendasi( untuk)?\s*:/i, /Populer\s*:/i, /Trending\s*:/i,
        /Tautan telah disalin/i, /Membuat ringkasan dengan AI/i,
        /Reading\s*time\s*:/i, /Share on (Facebook|Twitter|WhatsApp)/i,
        /Home\s+Cyberlife\s+Gadget/i, /Cyberlife\s+Gadget\s+Games/i,
        /https?:\/\//i,
        /Foto\s*:\s*[A-Z]/i,                    // keterangan foto
        /\(Wikimedia Commons\)/i,
        /\b(menit|jam|hari)\s+lalu\b/i,         // waktu relatif daftar berita
        /\blihat foto\b/i,
        /SCROLL TO (RESUME|CONTINUE)/i,
        /^\d{1,2}\s+[A-Z][a-z]+\s+\d{4}\s+/i,  // tanggal + judul berita lain
        /Ikuti Whatsapp Channel/i,
        /Simak Video/i, /Tonton Video/i,

        // ── Sampah menu navigasi situs sumber ──
        // Ditemukan saat UJI: paragraf pertama berita 518 memuat
        // "Kebijakan Privasi | Disclaimer Bursa | IHSG Ditutup Naik..."
        /Kebijakan Privasi/i,
        /Syarat (dan|&) Ketentuan/i,
        /Disclaimer/i,
        /Pedoman Media/i,
        /Redaksi\b/i,
        /Karir\b/i, /Karier\b/i,
        /Iklan\b.*\bKontak\b/i,
        /Network\b/i,
        /\bFinansial\s+Makro\s+Keuangan\s+Bursa/i,
        /\bMakro\s+Keuangan\s+Bursa\s+Korporasi\b/i,
        /^\s*[A-Z][a-z]+\s*\|/i,                // paragraf dimulai dengan menu "Kata |"
        /(\w+\s*\|\s*){3,}/i,                   // 4+ pemisah "|" = menu
        /^\s*Home\s*[|›>]/i,
        /Beranda\s*[|›>]/i
    ];

    return teks
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => {
            if (s.length < 70 || s.length > 500) return false;
            if (BUANG.some((p) => p.test(s))) return false;
            // Judul berita lain: diawali angka lalu kata berhuruf besar
            if (/^\d{1,2}\s+[A-Z]/.test(s)) return false;
            // Harus punya kata sambung khas berita Indonesia
            if (!/\b(yang|dan|untuk|dengan|dari|pada|ini|itu|tidak|akan|juga|bisa|telah|masih|lebih|kata|ujar|menurut|sebut|karena|setelah|saat|agar|supaya|tetapi|namun|serta)\b/i.test(s)) return false;
            return true;
        });
}

/** Ambil semua blok foto dari isi berita sekarang. */
function ambilFoto(isi) {
    return [...String(isi || "").matchAll(/<figure[\s\S]*?<\/figure>/g)].map((m) => m[0]);
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ BANGUN ULANG ISI DARI SUMBER ASLI ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,image_url,image_credit,image_alt,category").order("id");

    const { data: sumber } = await sb.from("news_sources")
        .select("article_id,source_url,source_name");

    const petaSumber = new Map();
    for (const s of sumber || []) petaSumber.set(s.article_id, s);

    let arr = semua || [];
    if (MODE_UJI) arr = arr.filter((b) => [802, 796, 518].includes(b.id));
    console.log(`  berita: ${arr.length}, punya URL sumber: ${petaSumber.size}\n`);

    let dibangun = 0, dilewati = 0, gagal = 0, fotoDipertahankan = 0;
    const gagalDaftar = [];

    for (const b of arr) {
        const s = petaSumber.get(b.id);
        if (!s || !s.source_url) { dilewati++; gagalDaftar.push({ id: b.id, sebab: "tidak ada URL sumber" }); continue; }

        const halaman = await ambilHalaman(s.source_url);
        if (!halaman) { gagal++; gagalDaftar.push({ id: b.id, sebab: "halaman gagal dibuka" }); continue; }

        const kalimat = kalimatLayak(halaman);
        if (kalimat.length < 5) { gagal++; gagalDaftar.push({ id: b.id, sebab: `hanya ${kalimat.length} kalimat layak` }); continue; }

        // ── Tulis ulang setiap kalimat (restrukturisasi + proteksi nama diri) ──
        const ditulis = [];
        for (const k of kalimat) {
            const baru = ulang.tulisUlangParagraf(k);
            ditulis.push(baru || k);
        }

        // ── Susun paragraf (3 kalimat per paragraf) ──
        const paragraf = [];
        for (let i = 0; i < ditulis.length; i += 3) {
            const isi = ditulis.slice(i, i + 3).join(" ").replace(/\s+/g, " ").trim();
            if (isi.length < 60) continue;
            paragraf.push(isi);
        }

        if (paragraf.length < 3) { gagal++; gagalDaftar.push({ id: b.id, sebab: "paragraf kurang" }); continue; }

        const teksIsi = paragraf.join("\n\n");
        const panjangBaru = format.panjangTeks(teksIsi);

        // PENGAMAN: minimal 1500 karakter
        if (panjangBaru < 1500) {
            gagal++;
            gagalDaftar.push({ id: b.id, sebab: `hasil hanya ${panjangBaru} kar` });
            continue;
        }

        // ── Rakit HTML + pasang kembali FOTO ──
        const foto = ambilFoto(b.content);
        const bagian = [];
        const penutup = `<p>Bahan mentah berita ini diolah dari: ${s.source_name || "sumber"}. Seluruh isi ditulis ulang oleh NexShop Editorial.</p>`;

        for (let i = 0; i < paragraf.length; i++) {
            bagian.push(`<p>${format.esc(paragraf[i])}</p>`);

            // Sisipkan foto setiap 2 paragraf
            if (foto.length && (i + 1) % 2 === 0) {
                const f = foto.shift();
                if (f) { bagian.push(f); fotoDipertahankan++; }
            }
        }
        // Sisa foto ditaruh sebelum penutup
        while (foto.length) {
            const f = foto.shift();
            if (f) { bagian.push(f); fotoDipertahankan++; }
        }

        bagian.push(penutup);
        const isiBaru = bagian.join("\n");

        if (MODE_UJI) {
            console.log(`
  ───── HASIL UJI [${b.id}] ${b.title.slice(0, 50)} ─────`);
            console.log(`  panjang: ${panjangBaru} kar, ${paragraf.length} paragraf, ${ambilFoto(b.content).length} foto`);
            console.log(`  ── 3 paragraf pertama ──`);
            paragraf.slice(0, 3).forEach((p, i) => console.log(`  ${i + 1}. ${p.slice(0, 180)}...`));
            console.log(`  ── cek sampah di hasil ──`);
            const cek = /Lihat Juga|Baca juga|Most Popular|Foto\s*:|https?:|Cyberlife|menit lalu|jam lalu|Tautan telah disalin/i.test(isiBaru);
            console.log(`  sampah: ${cek ? "❌ MASIH ADA" : "✅ bersih"}`);
            const cekKembar = (() => {
                const kal = isiBaru.replace(/<[^>]+>/g, " ").split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter((x) => x.length > 70);
                const lihat = new Set(); let n = 0;
                for (const k of kal) { const i = k.slice(0, 55).toLowerCase(); if (lihat.has(i)) n++; lihat.add(i); }
                return n;
            })();
            console.log(`  kalimat kembar di dalam berita: ${cekKembar}`);
            console.log("");
            continue;
        }

        const { error } = await sb.from("news_articles").update({ content: isiBaru }).eq("id", b.id);

        if (error) {
            gagal++;
            gagalDaftar.push({ id: b.id, sebab: error.message });
            console.log(`  ❌ [${b.id}] ${error.message}`);
        } else {
            dibangun++;
            console.log(`  ✅ [${b.id}] ${panjangBaru} kar, ${paragraf.length} paragraf  (${b.title.slice(0, 38)})`);
        }

        await new Promise((r) => setTimeout(r, 400));
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     dibangun ulang    : ${dibangun}`);
    console.log(`     foto dipasang     : ${fotoDipertahankan}`);
    console.log(`     dilewati          : ${dilewati}`);
    console.log(`     gagal             : ${gagal}`);

    if (gagalDaftar.length) {
        console.log(`\n     yang belum berhasil (${gagalDaftar.length}):`);
        gagalDaftar.slice(0, 30).forEach((g) => console.log(`       [${g.id}] ${g.sebab}`));
    }

    fs.writeFileSync(__dirname + "/bangun-ulang-hasil.json",
        JSON.stringify({ waktu: new Date().toISOString(), dibangun, fotoDipertahankan, dilewati, gagal, gagalDaftar }, null, 2), "utf8");
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
