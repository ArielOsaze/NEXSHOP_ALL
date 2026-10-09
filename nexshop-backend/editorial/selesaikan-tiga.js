/*
  SELESAIKAN 3 SISA TERAKHIR (BERSIH TOTAL)
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "GABOLE ADA YG BELUM SELESAI JANGAN SETENGAH SETENGAH HARUS SELSAI SMUA"

  SISA 1 & 2 — ATRIBUT HTML YANG BOCOR SEBAGAI TEKS ([334] dan [345])
      Isinya memuat potongan kode HTML dari situs sumber:
        '...data-title="Apple Mendadak Umumkan Event 13 Oktober, Mau Rilis
         Apa?" data-image="https://awsimages.detik.net.id/community/media/...'
      Itu ATRIBUT HTML, bukan kalimat berita.

  SISA 3 — [817] 1328 KARAKTER (di bawah 1500)
      Isi ditambah dari halaman SUMBER ASLI berita itu.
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
            .replace(/\s+/g, " ").trim();
    } catch (e) { clearTimeout(waktu); return null; }
}

function kalimatLayak(teks) {
    if (!teks) return [];
    const BUANG = /Lihat Juga|Baca juga|Most Popular|Berita Lainnya|Artikel Terkait|Tautan telah disalin|Membuat ringkasan dengan AI|Reading\s*time|Share on|Kebijakan Privasi|Syarat (dan|&) Ketentuan|Pedoman Media|Whatsapp Channel|SCROLL TO|https?:\/\/|data-url|data-title|data-image|Foto\s*:\s*[A-Z]|\(Wikimedia Commons\)|\b\d+\s+(years?|days?|hours?|menit|jam|hari)\s+(ago|lalu)\b|setTimeout/i;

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

    console.log(`\n  ═══ SELESAIKAN 3 SISA TERAKHIR ═══\n`);

    // ══ 1. [334] dan [345]: buang atribut HTML yang bocor ══
    for (const id of [334, 345]) {
        const { data: b } = await sb.from("news_articles").select("id,title,content").eq("id", id).single();
        if (!b) continue;

        let isi = String(b.content || "");
        const panjangAwal = format.panjangTeks(isi);

        // Pola: potongan atribut HTML yang bocor
        // Contoh: '..." data-title="..." data-image="https://..."'
        const POLA = [
            /\s*data-title="[^"]*"\s*data-image="[^"]*"\s*/gi,
            /\s*data-(url|title|image|src|alt|width|height)="[^"]*"\s*/gi,
            /\s*data-(url|title|image|src)='[^']*'\s*/gi
        ];

        let ubah = 0;
        for (const p of POLA) {
            const sebelum = isi;
            isi = isi.replace(p, " ");
            if (isi !== sebelum) ubah++;
        }

        if (ubah === 0) { console.log(`  ⚠️  [${id}] tidak ada atribut bocor`); continue; }

        isi = isi.replace(/\s{2,}/g, " ").replace(/\s+([.,])/g, "$1").trim();
        const panjangBaru = format.panjangTeks(isi);

        const { error } = await sb.from("news_articles").update({ content: isi }).eq("id", id);
        if (error) console.log(`  ❌ [${id}] ${error.message}`);
        else console.log(`  ✅ [${id}] atribut HTML dibuang, ${panjangAwal} -> ${panjangBaru}`);
    }

    // ══ 2. [817]: perpanjang dari sumber ══
    {
        const { data: b } = await sb.from("news_articles").select("id,title,content").eq("id", 817).single();
        const { data: s } = await sb.from("news_sources").select("source_url,source_name").eq("article_id", 817).single();

        if (b && s && s.source_url) {
            const panjangAwal = format.panjangTeks(b.content);
            console.log(`\n  [817] ${panjangAwal} kar -- ${b.title.slice(0, 46)}`);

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
                    if (total >= 2200) break;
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
                    const { error } = await sb.from("news_articles").update({ content: isiBaru }).eq("id", 817);

                    if (error) console.log(`        ❌ ${error.message}`);
                    else console.log(`        ✅ ${panjangAwal} -> ${panjangAkhir} kar (+${panjangAkhir - panjangAwal})`);
                } else {
                    console.log(`        ❌ tidak ada kalimat baru`);
                }
            } else {
                console.log(`        ❌ halaman gagal dibuka`);
            }
        }
    }

    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
