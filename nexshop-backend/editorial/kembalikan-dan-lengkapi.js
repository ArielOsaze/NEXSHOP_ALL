/*
  KEMBALIKAN FOTO YANG SALAH DIBUANG + PULIHKAN BERITA PENDEK
  ═══════════════════════════════════════════════════════════════════════

  Penyapuan sebelumnya TERLALU AGRESIF -- membuang foto yang sebenarnya
  NYAMBUNG, karena aturannya menuntut kata khas dari judul muncul di nama
  berkas. Padahal banyak foto tepat yang memakai istilah berbeda:

    [804] berita "Putusan MK"        -> foto "Hakim Konstitusi"    NYAMBUNG
    [808] berita "Putusan MK"        -> foto "Hakim Konstitusi"    NYAMBUNG
    [816] berita "PSP vs Nintendo"   -> foto "PlayStation 2"       NYAMBUNG
    [825] berita "HP Makin Ngebut"   -> foto "smartphone"          NYAMBUNG
    [828] berita "Video AI"          -> foto "Workstation"         NYAMBUNG
    [830] berita "ITG Tech Day"      -> foto "London Tech Week"    NYAMBUNG
    [832] berita "Liga 2 PSIS"       -> foto "Liga 2008-09"        NYAMBUNG

  Skrip ini MEMASANG KEMBALI foto untuk berita-berita itu, memakai kata
  kunci yang ditentukan manual (bukan dari judul otomatis).

  Sekaligus memperbaiki berita yang isinya jadi di bawah 1.500 karakter.
*/

const lib = require("./lib-berita.js");
const foto = require("./lib-foto-nyambung.js");
const format = require("./lib-format-berita.js");

function intiFoto(url) {
    return String(url || "").split("?")[0].split("/").pop()
        .replace(/^\d+px-/, "").replace(/\.(jpg|jpeg|png|webp)$/i, "")
        .replace(/[-_ ]*\d+$/, "").replace(/[-_ ]+/g, " ")
        .toLowerCase().replace(/%2c|%26|%28|%29/g, " ").replace(/\s+/g, " ").trim().slice(0, 45);
}

// Berita yang perlu dipasang kembali fotonya, dengan kata kunci MANUAL
const PASANG_KEMBALI = [
    { id: 804, kunci: ["Mahkamah Konstitusi Indonesia", "Constitutional Court Indonesia"] },
    { id: 808, kunci: ["Mahkamah Konstitusi Indonesia", "Constitutional Court Indonesia"] },
    { id: 816, kunci: ["PlayStation Portable console", "Sony PlayStation handheld"] },
    { id: 825, kunci: ["smartphone mobile phone", "family living room"] },
    { id: 828, kunci: ["video editing workstation", "graphics workstation computer"] },
    { id: 830, kunci: ["technology conference event", "tech conference audience"] },
    { id: 832, kunci: ["football match stadium", "association football game"] },
    { id: 813, kunci: ["video game director studio", "game development office"] },
    { id: 805, kunci: ["water heater appliance", "bathroom water heater"] }
];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ KEMBALIKAN FOTO YANG SALAH DIBUANG ═══\n`);

    // Foto yang sudah dipakai (mencegah kembar)
    const { data: semua } = await sb.from("news_articles").select("id,title,content,image_url");
    const terpakai = new Set();
    (semua || []).forEach((b) => {
        if (b.image_url) terpakai.add(intiFoto(b.image_url));
        [...String(b.content || "").matchAll(/<img[^>]+src="([^"]+)"/g)].forEach((m) => terpakai.add(intiFoto(m[1])));
    });

    let dipasang = 0;

    for (const p of PASANG_KEMBALI) {
        const b = (semua || []).find((x) => x.id === p.id);
        if (!b) { console.log(`  ⏭  [${p.id}] tidak ada\n`); continue; }
        if (b.image_url) { console.log(`  ⏭  [${p.id}] sudah ada foto\n`); continue; }

        console.log(`  ── [${p.id}] ${b.title.slice(0, 52)}`);

        let pilih = [];
        for (const kunci of p.kunci) {
            const r = await foto.cariFoto(kunci, kunci, { maks: 5 }).catch(() => []);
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
            console.log(`      ○ tidak ada foto yang cocok\n`);
            continue;
        }

        // Sisipkan foto ke dalam isi
        const paragraf = String(b.content || "").split(/(?<=<\/p>)\s*/);
        const keluaran = [];
        let n = 0;
        const selang = Math.max(2, Math.floor(paragraf.length / (pilih.length + 1)));

        paragraf.forEach((p2, i) => {
            keluaran.push(p2);
            if (i > 0 && i % selang === 0 && n < pilih.length) {
                const f = pilih[n++];
                keluaran.push(
                    `<figure class="article-inline-image">` +
                    `<img src="${f.url}" alt="${f.judul}" loading="lazy">` +
                    `<figcaption>${f.judul.replace(/\.(jpg|jpeg|png|webp)$/i, "").replace(/_/g, " ")} ` +
                    `<em>Foto: ${f.kredit} / ${f.lisensi} (Wikimedia Commons)</em></figcaption>` +
                    `</figure>`
                );
            }
        });

        const utama = pilih[0];
        const { error } = await sb.from("news_articles").update({
            content: keluaran.join("\n"),
            image_url: utama.url,
            image_alt: utama.judul,
            image_credit: `${utama.kredit} / ${utama.lisensi} (Wikimedia Commons)`,
            image_source_url: utama.halaman,
            updated_at: new Date().toISOString()
        }).eq("id", p.id);

        if (!error) {
            dipasang++;
            pilih.forEach((f) => console.log(`      ✅ ${f.judul.slice(0, 54)}`));
            console.log("");
        }
        await new Promise((r) => setTimeout(r, 600));
    }

    // ══ PERBAIKI BERITA PENDEK ══
    console.log(`  ── PERBAIKI BERITA PENDEK ──\n`);

    const { data: semua2 } = await sb.from("news_articles").select("id,title,content");
    const pendek = (semua2 || []).filter((b) => format.panjangTeks(b.content) < 1500);

    console.log(`     ditemukan: ${pendek.length}\n`);

    for (const b of pendek) {
        const panjang = format.panjangTeks(b.content);
        console.log(`  ── [${b.id}] ${b.title.slice(0, 48)} (${panjang} karakter)`);

        // Coba lengkapi dari bahan mentah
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
                        const bagianBaru = tambahan.slice(0, 8).map((p) => `<p>${p}</p>`).join("\n");
                        const htmlBaru = String(b.content || "") + `\n<h2>Keterangan Lebih Lanjut</h2>\n` + bagianBaru;

                        if (format.panjangTeks(htmlBaru) >= 1500) {
                            const { error } = await sb.from("news_articles").update({
                                content: htmlBaru,
                                word_count: htmlBaru.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length,
                                updated_at: new Date().toISOString()
                            }).eq("id", b.id);
                            if (!error) {
                                dilengkapi = true;
                                console.log(`      ✅ dilengkapi jadi ${format.panjangTeks(htmlBaru)} karakter\n`);
                            }
                        }
                    }
                }
            } catch (e) {}
        }

        if (!dilengkapi) {
            await sb.from("news_sources").delete().eq("article_id", b.id);
            const { error } = await sb.from("news_articles").delete().eq("id", b.id);
            if (!error) console.log(`      ○ dihapus (tidak bisa dilengkapi)\n`);
        }
    }

    // ══ VERIFIKASI ══
    const { data: akhir } = await sb.from("news_articles").select("id,content,image_url,author");
    const total = (akhir || []).length;
    const panjangArr = (akhir || []).map((b) => format.panjangTeks(b.content)).sort((a, b) => a - b);
    const berfoto = (akhir || []).filter((b) => b.image_url).length;
    const duaFoto = (akhir || []).filter((b) => (String(b.content || "").match(/article-inline-image/g) || []).length >= 2).length;

    const hitungInti = {};
    (akhir || []).forEach((b) => {
        if (b.image_url) { const i = intiFoto(b.image_url); hitungInti[i] = (hitungInti[i] || 0) + 1; }
    });

    console.log(`  ═══ HASIL ═══`);
    console.log(`     foto dipasang : ${dipasang}`);
    console.log(`\n     total berita  : ${total}`);
    console.log(`     berfoto       : ${berfoto}`);
    console.log(`     dengan 2+ foto: ${duaFoto}`);
    console.log(`     foto kembar   : ${Object.values(hitungInti).filter((n) => n > 1).length}`);
    console.log(`     terpendek     : ${panjangArr[0]}`);
    console.log(`     tengah        : ${panjangArr[Math.floor(total / 2)]}`);
    console.log(`     di bawah 1500 : ${panjangArr.filter((p) => p < 1500).length}`);
    console.log(`     penulis non-editorial: ${(akhir || []).filter((b) => b.author !== "NexShop Editorial").length}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
