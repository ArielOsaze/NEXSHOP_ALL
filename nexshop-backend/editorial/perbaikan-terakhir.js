/*
  PERBAIKAN TERAKHIR: FOTO MELENCENG + BERITA PENDEK
  ═══════════════════════════════════════════════════════════════════════

  SISA MASALAH dari pemeriksaan akhir:
    - 15 dari 269 foto tidak jelas kaitannya dengan beritanya
    - 3 berita isinya di bawah 1.500 karakter

  CATATAN PENTING tentang "15 foto": sebagian adalah POSITIF PALSU --
  pemeriksa otomatis menilainya melenceng padahal nyambung:
      berita "Antivirus" -> foto "Cybersecurity"        (NYAMBUNG)
      berita "AI dan Keamanan" -> foto "Cybersecurity"  (NYAMBUNG)
  Karena itu skrip ini memakai penilaian MANUAL per berita, bukan
  mengganti semuanya membabi buta.

  Untuk foto yang BENAR-BENAR melenceng, dicari pengganti yang tepat.
  Kalau tidak ada, fotonya dibuang.

  Untuk berita yang terlalu pendek, isinya diisi dari bahan mentah yang
  masih tersimpan di news_sources.
*/

const fs = require("fs");
const path = require("path");
const lib = require("./lib-berita.js");
const foto = require("./lib-foto-nyambung.js");
const format = require("./lib-format-berita.js");

function intiFoto(url) {
    return String(url || "").split("?")[0].split("/").pop()
        .replace(/^\d+px-/, "").replace(/\.(jpg|jpeg|png|webp)$/i, "")
        .replace(/[-_ ]*\d+$/, "").replace(/[-_ ]+/g, " ")
        .toLowerCase().replace(/%2c|%26|%28|%29/g, " ").replace(/\s+/g, " ").trim().slice(0, 45);
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ PERBAIKAN TERAKHIR ═══\n`);

    // ══ 1. FOTO YANG BENAR-BENAR MELENCENG ══
    // Daftar ini disusun dari pemeriksaan: hanya yang JELAS tidak berkaitan.
    // Yang nyambung (Antivirus->Cybersecurity) TIDAK dimasukkan.
    const MELENCENG = [
        { id: 115, sebab: "berita Xinet/NexShop tapi foto kecerdasan artifisial umum",
          kunci: ["Xinet digital product company", "NexShop platform digital"] },
        { id: 118, sebab: "berita 5G tapi foto gedung Google",
          kunci: ["5G cellular tower antenna", "5G network technology"] },
        { id: 224, sebab: "berita cas ponsel tapi foto kabel listrik",
          kunci: ["smartphone charging battery", "phone charger cable"] },
        { id: 385, sebab: "berita FIFA ASEAN Cup tapi foto gedung bursa saham",
          kunci: ["football stadium match", "association football game"] },
        { id: 454, sebab: "berita Samsung Galaxy AI tapi foto keamanan siber",
          kunci: ["Samsung Galaxy smartphone", "Samsung artificial intelligence"] },
        { id: 455, sebab: "berita 5 game konservasi tapi foto Game Boy lawas",
          kunci: ["video game conservation", "wildlife conservation game"] }
    ];

    console.log(`  ── 1. FOTO MELENCENG (${MELENCENG.length} berita) ──\n`);

    // Foto yang sudah dipakai berita lain (untuk mencegah kembar)
    const { data: semua } = await sb.from("news_articles").select("id,title,content,image_url");
    const terpakai = new Set();
    (semua || []).forEach((b) => {
        if (b.image_url) terpakai.add(intiFoto(b.image_url));
        [...String(b.content || "").matchAll(/<img[^>]+src="([^"]+)"/g)].forEach((m) => terpakai.add(intiFoto(m[1])));
    });

    let diganti = 0, dibuang = 0;

    for (const m of MELENCENG) {
        const b = (semua || []).find((x) => x.id === m.id);
        if (!b) { console.log(`  ⏭  [${m.id}] tidak ada`); continue; }

        // Buang foto lamanya dari daftar terpakai supaya bisa dipakai berita lain
        if (b.image_url) terpakai.delete(intiFoto(b.image_url));

        console.log(`  ── [${m.id}] ${b.title.slice(0, 50)}`);
        console.log(`     sebab: ${m.sebab}`);

        // Cari pengganti dengan kata kunci yang SUDAH DIPERBAIKI
        let pilih = [];
        for (const kunci of m.kunci) {
            const r = await foto.cariFoto(kunci, kunci, { maks: 4 }).catch(() => []);
            for (const f of r) {
                const i = intiFoto(f.url);
                if (terpakai.has(i)) continue;
                terpakai.add(i);
                pilih.push(f);
                if (pilih.length >= 3) break;
            }
            if (pilih.length >= 3) break;
        }

        if (pilih.length === 0) {
            // Tidak ada pengganti -> buang fotonya
            const htmlBaru = String(b.content || "")
                .replace(/<figure class="article-inline-image">[\s\S]*?<\/figure>/g, "");
            const { error } = await sb.from("news_articles").update({
                content: htmlBaru,
                image_url: null, image_alt: null, image_credit: null, image_source_url: null,
                updated_at: new Date().toISOString()
            }).eq("id", m.id);

            if (!error) {
                dibuang++;
                console.log(`     ○ foto dibuang (tidak ada pengganti yang nyambung)\n`);
            }
            continue;
        }

        // Ganti dengan foto baru
        let htmlBaru = String(b.content || "");
        let n = 0;
        htmlBaru = htmlBaru.replace(/<figure class="article-inline-image">[\s\S]*?<\/figure>/g, () => {
            if (n >= pilih.length) return "";
            const f = pilih[n++];
            return `<figure class="article-inline-image">` +
                `<img src="${f.url}" alt="${f.judul}" loading="lazy">` +
                `<figcaption>${f.judul.replace(/\.(jpg|jpeg|png|webp)$/i, "").replace(/_/g, " ")} ` +
                `<em>Foto: ${f.kredit} / ${f.lisensi} (Wikimedia Commons)</em></figcaption>` +
                `</figure>`;
        });

        const utama = pilih[0];
        const { error } = await sb.from("news_articles").update({
            content: htmlBaru,
            image_url: utama.url,
            image_alt: utama.judul,
            image_credit: `${utama.kredit} / ${utama.lisensi} (Wikimedia Commons)`,
            image_source_url: utama.halaman,
            updated_at: new Date().toISOString()
        }).eq("id", m.id);

        if (!error) {
            diganti++;
            pilih.forEach((f) => console.log(`     ✅ ${f.judul.slice(0, 58)}`));
            console.log("");
        }
        await new Promise((r) => setTimeout(r, 600));
    }

    console.log(`     diganti: ${diganti} | dibuang: ${dibuang}\n`);

    // ══ 2. BERITA TERLALU PENDEK ══
    console.log(`  ── 2. BERITA TERLALU PENDEK ──\n`);

    const { data: semua2 } = await sb.from("news_articles").select("id,title,content");
    const pendek = (semua2 || []).filter((b) => format.panjangTeks(b.content) < 1500);

    console.log(`     ditemukan: ${pendek.length}\n`);

    let dihapus = 0;

    for (const b of pendek) {
        const panjang = format.panjangTeks(b.content);
        console.log(`  ── [${b.id}] ${b.title.slice(0, 50)}`);
        console.log(`     panjang: ${panjang} karakter`);

        // Coba lengkapi dari bahan mentah (news_sources menyimpan tautan asli)
        const { data: sumber } = await sb.from("news_sources")
            .select("source_url").eq("article_id", b.id).limit(1);

        let dilengkapi = false;

        if (sumber && sumber[0] && sumber[0].source_url) {
            try {
                const libIsi = require("./lib-isi-artikel.js");
                const isi = await libIsi.ambilIsiPenuh(sumber[0].source_url);

                if (isi && isi.paragraf && isi.paragraf.length > 0) {
                    const tulisUlang = require("./lib-tulis-ulang3.js");
                    const tambahan = isi.paragraf
                        .map((p) => { try { return tulisUlang.tulisUlangParagraf(p); } catch (e) { return p; } })
                        .filter((p) => p && p.length > 40);

                    if (tambahan.length > 0) {
                        // Tambahkan sebagai bagian baru di akhir isi
                        const bagianBaru = tambahan.slice(0, 8).map((p) => `<p>${p}</p>`).join("\n");
                        const htmlBaru = String(b.content || "") +
                            `\n<h2>Keterangan Lebih Lanjut</h2>\n` + bagianBaru;

                        const panjangBaru = format.panjangTeks(htmlBaru);

                        if (panjangBaru >= 1500) {
                            const { error } = await sb.from("news_articles").update({
                                content: htmlBaru,
                                word_count: htmlBaru.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length,
                                updated_at: new Date().toISOString()
                            }).eq("id", b.id);

                            if (!error) {
                                dilengkapi = true;
                                console.log(`     ✅ dilengkapi jadi ${panjangBaru} karakter\n`);
                            }
                        }
                    }
                }
            } catch (e) {
                console.log(`     ⚠️  gagal ambil bahan: ${e.message.slice(0, 40)}`);
            }
        }

        if (!dilengkapi) {
            // Tidak bisa dilengkapi -> hapus (isi terlalu tipis untuk disebut berita)
            await sb.from("news_sources").delete().eq("article_id", b.id);
            const { error } = await sb.from("news_articles").delete().eq("id", b.id);
            if (!error) {
                dihapus++;
                console.log(`     ○ dihapus (tidak bisa dilengkapi)\n`);
            }
        }
    }

    console.log(`     dihapus: ${dihapus}\n`);

    // ══ VERIFIKASI ══
    const { data: akhir } = await sb.from("news_articles").select("id,content,image_url");
    const total = (akhir || []).length;
    const panjangArr = (akhir || []).map((b) => format.panjangTeks(b.content)).sort((a, b) => a - b);
    const berfoto = (akhir || []).filter((b) => b.image_url).length;

    const hitungInti = {};
    (akhir || []).forEach((b) => {
        if (b.image_url) { const i = intiFoto(b.image_url); hitungInti[i] = (hitungInti[i] || 0) + 1; }
    });

    console.log(`  ═══ HASIL ═══`);
    console.log(`     total berita  : ${total}`);
    console.log(`     terpendek     : ${panjangArr[0]}`);
    console.log(`     tengah        : ${panjangArr[Math.floor(total / 2)]}`);
    console.log(`     di bawah 1500 : ${panjangArr.filter((p) => p < 1500).length}`);
    console.log(`     berfoto       : ${berfoto}`);
    console.log(`     foto kembar   : ${Object.values(hitungInti).filter((n) => n > 1).length}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
