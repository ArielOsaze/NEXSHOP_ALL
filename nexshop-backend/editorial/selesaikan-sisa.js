/*
  SELESAIKAN 4 SISA TERAKHIR
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "GABOLE ADA YG BELUM SELESAI JANGAN SETENGAH SETENGAH HARUS SELSAI SMUA"

  SISA 1 — [690] HTML RUSAK (p 10 buka / 9 tutup)
      Ada satu <p> yang tidak ditutup. Diperbaiki dengan menambahkan </p>.

  SISA 2 — [753] PARAGRAF TERPOTONG
      "...hormati satu sama lain,&quot; tambah eks pelatih Timnas Indonesia itu"
      Kutipannya terputus. Diperbaiki dengan menutup kutipan & kalimat.

  SISA 3 — [817] PARAGRAF TERPOTONG
      "...ders dan The Finals Dapat Adaptasi Film dan Serial TV by Nadia Haudina"
      Itu KREDIT PENULIS dari daftar berita lain yang ikut tersalin.
      Kalimatnya dibuang (bukan bagian berita).

  SISA 4 — [415] 1335 KARAKTER (di bawah 1500)
      Isi ditambah dari halaman SUMBER ASLI berita itu (CNN Indonesia).

  Semua perbaikan memakai ID eksplisit, bukan pola luas.
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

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
            .replace(/&mdash;/g, "—").replace(/\s+/g, " ").trim();
    } catch (e) { clearTimeout(waktu); return null; }
}

function kalimatLayak(teks) {
    if (!teks) return [];
    const BUANG = /Lihat Juga|Baca juga|Most Popular|Berita Lainnya|Artikel Terkait|Tautan telah disalin|Membuat ringkasan dengan AI|Reading\s*time|Share on|Kebijakan Privasi|Syarat (dan|&) Ketentuan|Pedoman Media|Whatsapp Channel|SCROLL TO|https?:\/\/|Foto\s*:\s*[A-Z]|\(Wikimedia Commons\)|\b\d+\s+(years?|days?|hours?|menit|jam|hari)\s+(ago|lalu)\b|setTimeout|data-url/i;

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

    console.log(`\n  ═══ SELESAIKAN 4 SISA TERAKHIR ═══\n`);

    // ══ 1. [690] HTML RUSAK ══
    {
        const { data: b } = await sb.from("news_articles").select("id,title,content").eq("id", 690).single();
        if (b) {
            let isi = String(b.content || "");
            const pBuka = (isi.match(/<p[^>]*>/g) || []).length;
            const pTutup = (isi.match(/<\/p>/g) || []).length;

            if (pBuka > pTutup) {
                // Cari <p> terakhir yang belum ditutup, tambahkan </p> sebelum penutup
                const kurang = pBuka - pTutup;
                const penutup = isi.match(/<p[^>]*>[^<]*diolah dari[^<]*<\/p>\s*$/i);

                if (penutup) {
                    isi = isi.replace(penutup[0], "</p>\n".repeat(kurang) + penutup[0]);
                } else {
                    isi = isi + "</p>\n".repeat(kurang);
                }

                const { error } = await sb.from("news_articles").update({ content: isi }).eq("id", 690);
                if (error) console.log(`  ❌ [690] ${error.message}`);
                else console.log(`  ✅ [690] ${kurang} tag </p> ditambahkan (HTML diperbaiki)`);
            } else {
                console.log(`  ( [690] HTML ternyata seimbang )`);
            }
        }
    }

    // ══ 2. [753] PARAGRAF TERPOTONG ══
    {
        const { data: b } = await sb.from("news_articles").select("id,title,content").eq("id", 753).single();
        if (b) {
            let isi = String(b.content || "");
            const sebelum = isi;

            // Tutup kutipan & kalimat yang terputus
            isi = isi.replace(
                /(hormati satu sama lain,&quot; tambah eks pelatih Timnas Indonesia itu)(\s*)(<\/p>)/gi,
                '$1.$2$3'
            );
            isi = isi.replace(/(Timnas Indonesia itu)(\s*)(<\/p>)/gi, '$1.$2$3');

            if (isi !== sebelum) {
                const { error } = await sb.from("news_articles").update({ content: isi }).eq("id", 753);
                if (error) console.log(`  ❌ [753] ${error.message}`);
                else console.log(`  ✅ [753] kalimat terpotong ditutup`);
            } else {
                console.log(`  ⚠️  [753] pola tidak cocok`);
            }
        }
    }

    // ══ 3. [817] PARAGRAF TERPOTONG (kredit penulis daftar berita) ══
    {
        const { data: b } = await sb.from("news_articles").select("id,title,content").eq("id", 817).single();
        if (b) {
            let isi = String(b.content || "");
            const paras = [...isi.matchAll(/<p[^>]*>[\s\S]*?<\/p>/g)];
            let buang = 0;

            for (const m of paras) {
                const t = m[0].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
                if (/by Nadia Haudina|Dapat Adaptasi Film dan Serial TV by/i.test(t)) {
                    isi = isi.split(m[0]).join("");
                    buang++;
                }
            }

            if (buang > 0) {
                isi = isi.replace(/\n{3,}/g, "\n\n").trim();
                const { error } = await sb.from("news_articles").update({ content: isi }).eq("id", 817);
                if (error) console.log(`  ❌ [817] ${error.message}`);
                else console.log(`  ✅ [817] ${buang} paragraf kredit penulis dibuang`);
            } else {
                console.log(`  ⚠️  [817] pola tidak cocok`);
            }
        }
    }

    // ══ 4. [415] DIPERPANJANG DARI SUMBER ══
    {
        const { data: b } = await sb.from("news_articles").select("id,title,content").eq("id", 415).single();
        const { data: s } = await sb.from("news_sources").select("source_url,source_name").eq("article_id", 415).single();

        if (b && s && s.source_url) {
            const panjangAwal = format.panjangTeks(b.content);
            console.log(`\n  [415] ${panjangAwal} kar -- ${b.title.slice(0, 46)}`);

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
                    if (total >= 2000) break;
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

                    const panjangAkhir = format.panjangTeks(isiBaru);
                    const { error } = await sb.from("news_articles").update({ content: isiBaru }).eq("id", 415);

                    if (error) console.log(`        ❌ ${error.message}`);
                    else console.log(`        ✅ ${panjangAwal} -> ${panjangAkhir} kar (+${panjangAkhir - panjangAwal})`);
                } else {
                    console.log(`        ❌ tidak ada kalimat baru dari sumber`);
                }
            } else {
                console.log(`        ❌ halaman gagal dibuka`);
            }
        }
    }

    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
