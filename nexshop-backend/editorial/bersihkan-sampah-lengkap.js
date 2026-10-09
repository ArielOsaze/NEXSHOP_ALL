/*
  BERSIHKAN SEMUA SAMPAH SITUS (DAFTAR LENGKAP) + PERPANJANG [799]
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "GABOLE ADA YG BELUM SELESAI JANGAN SETENGAH SETENGAH HARUS SELSAI SMUA"

  TEMUAN (dari pemeriksaan menyeluruh):
    Sampah ini masih ada di BANYAK berita, bukan hanya 2:
      "Dilarang keras mengambil konten, melakukan crawling atau pengindeksan
       otomatis ..."                       -> di 7+ berita (7xx)
      "Features DIS Way English ABC ..."     -> di [799] dan lain-lain
      "Indeks Berita Indeks Tag Indeks Topik More + JPNN.com »"  -> beberapa
      "For further information ... author@gamebrott.com"  -> [814]
      "Toggle navigation Home News Otomotif ..."  -> beberapa

  CARA KERJA:
    1. [799] diperpanjang dulu dari sumber (sekarang 1505 kar, kalau sampah
       dibuang jadi 1396 -- di bawah standar).
    2. Semua berita diperiksa: sampah dibuang.
    3. Hanya disimpan kalau hasil >= 1500 karakter.

  Daftar sampah dibuat LENGKAP (semua varian yang ditemukan).
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

/** Sampah lengkap (semua varian yang ditemukan di seluruh portal). */
const SAMPAH = [
    // Peringatan hak cipta situs (muncul di banyak berita)
    "Dilarang keras mengambil konten, melakukan crawling atau pengindeksan otomatis demi AI di situs web ini tanpa izin tertulis dari Kantor",
    "Dilarang keras mengambil konten, melakukan crawling atau pengindeksan otomatis",
    "tanpa izin tertulis dari Kantor",

    // Menu JPNN
    "Features DIS Way English ABC Indonesia Kriminal Widget Indeks Berita Indeks Tag Indeks Topik More +",
    "Indeks Berita Indeks Tag Indeks Topik More +",
    "JPNN.com &raquo;",
    "JPNN.com &amp;raquo;",
    "&raquo; Teknologi &raquo;",
    "&raquo; Kriminal &amp;",

    // Menu situs lain
    "Toggle navigation Home News Otomotif Teknologi Community Review Teknologi Videos Gaming Community Accessories Ragam Editor Choice",
    "Home News Otomotif Teknologi Community Review Teknologi Videos Gaming",
    "Muhammad Faisal Hadi Putra 09 October 2026 Bagikan: Highlight Artikel",
    "Highlight Artikel",

    // Penutup Gamebrott
    "For further information and other inquiries, you can contact us via author@gamebrott.com Tags: Nier Yoko Taro Summarize Share",
    "For further information and other inquiries, you can contact us via author@gamebrott.com",
    "Tags: Nier Yoko Taro Summarize Share",

    // Menu lain
    "Mobil Wisatawan Meledak dan Habis Terbakar di Dieng detikFood Momen Olla Ramlan dan Tristan Molina 'Sushi Date' hingga Dinner Romantis"
];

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
            .replace(/\s+/g, " ").trim();
    } catch (e) { clearTimeout(waktu); return null; }
}

function kalimatLayak(teks) {
    if (!teks) return [];
    const BUANG = /Lihat Juga|Baca juga|Most Popular|Berita Lainnya|Artikel Terkait|Tautan telah disalin|Membuat ringkasan dengan AI|Reading\s*time|Share on|Kebijakan Privasi|Syarat (dan|&) Ketentuan|Pedoman Media|Whatsapp Channel|SCROLL TO|https?:\/\/|data-url|data-title|data-image|Foto\s*:\s*[A-Z]|\(Wikimedia Commons\)|\b\d+\s+(years?|days?|hours?|menit|jam|hari)\s+(ago|lalu)\b|setTimeout|Dilarang keras|Indeks Berita|Toggle navigation|Highlight Artikel|gamebrott|JPNN\.com/i;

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

    console.log(`\n  ═══ BERSIHKAN SAMPAH LENGKAP + PERPANJANG [799] ═══\n`);

    // ══ 1. PERPANJANG [799] DULU ══
    {
        const { data: b } = await sb.from("news_articles").select("id,title,content").eq("id", 799).single();
        const { data: s } = await sb.from("news_sources").select("source_url,source_name").eq("article_id", 799).single();

        if (b && s && s.source_url) {
            const panjangAwal = format.panjangTeks(b.content);
            console.log(`  [799] ${panjangAwal} kar -- ${b.title.slice(0, 46)}`);

            const halaman = await ambilHalaman(s.source_url);
            if (halaman) {
                const kalimat = kalimatLayak(halaman);
                const sudah = String(b.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").toLowerCase();

                const baru = kalimat.filter((k) => {
                    const inti = k.slice(0, 50).toLowerCase().replace(/[^a-z0-9 ]/g, "").trim();
                    return inti.length >= 40 && !sudah.includes(inti);
                });

                const dipakai = [];
                let total = 0;
                for (const k of baru) {
                    if (total >= 1800) break;
                    const inti = k.slice(0, 45).toLowerCase();
                    if (dipakai.some((d) => d.slice(0, 45).toLowerCase() === inti)) continue;
                    dipakai.push(k);
                    total += k.length;
                }

                if (dipakai.length >= 1) {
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

                    const { error } = await sb.from("news_articles").update({ content: isiBaru }).eq("id", 799);
                    if (error) console.log(`        ❌ ${error.message}`);
                    else console.log(`        ✅ ${panjangAwal} -> ${format.panjangTeks(isiBaru)} kar (+${format.panjangTeks(isiBaru) - panjangAwal})`);
                } else {
                    console.log(`        ❌ tidak ada kalimat baru`);
                }
            } else {
                console.log(`        ❌ halaman gagal dibuka`);
            }
        }
    }

    // ══ 2. BERSIHKAN SAMPAH DI SEMUA BERITA ══
    console.log(`\n  ── Membersihkan sampah ──\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content").order("id");

    let diperbaiki = 0, totalBuang = 0, dilewati = 0;

    for (const b of semua || []) {
        let isi = String(b.content || "");
        const panjangAwal = format.panjangTeks(isi);
        let buang = 0;

        for (const s of SAMPAH) {
            if (!isi.includes(s)) continue;
            isi = isi.split(s).join(" ");
            buang++;
        }

        if (buang === 0) continue;

        isi = isi.replace(/\s{2,}/g, " ").replace(/\s+([.,])/g, "$1").replace(/<p>\s*<\/p>/g, "").replace(/\n{3,}/g, "\n\n").trim();
        const panjangBaru = format.panjangTeks(isi);

        if (panjangBaru < 1500) {
            dilewati++;
            console.log(`  ⚠️  [${b.id}] dilewati -- jadi ${panjangBaru} kar (${b.title.slice(0, 36)})`);
            continue;
        }

        const { error } = await sb.from("news_articles").update({ content: isi }).eq("id", b.id);
        if (error) console.log(`  ❌ [${b.id}] ${error.message}`);
        else {
            diperbaiki++; totalBuang += buang;
            console.log(`  ✅ [${b.id}] ${buang} sampah dibuang, ${panjangAwal} -> ${panjangBaru}`);
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     berita diperbaiki : ${diperbaiki}`);
    console.log(`     sampah dibuang    : ${totalBuang}`);
    console.log(`     dilewati          : ${dilewati}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
