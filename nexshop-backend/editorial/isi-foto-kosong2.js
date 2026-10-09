/*
  ISI FOTO BERITA YANG MASIH KOSONG (JALAN TERPISAH)
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "dan ini aku nemuoin banyak yg ga muncul fotonya benerin"
    "sama foto berita gabole ada foto yg sama di berita yg beda"
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"

  MASALAH: setelah penulisan berita, masih ada 106 berita tanpa foto.
  Itu yang terlihat sebagai "foto tidak muncul".

  Skrip ini HANYA mengisi foto -- tidak menyentuh isi berita.
  Dijalankan bertahap supaya tidak kehabisan waktu:

    node isi-foto-kosong2.js 40     -> kerjakan 40 berita

  Aturannya tetap ketat:
    - foto harus benar-benar cocok (nama berkas memuat kata kunci)
    - tidak boleh ada foto kembar antar berita
    - foto harus berkredit
    - kalau tidak ada yang cocok, berita itu dibiarkan tanpa foto
*/

const fs = require("fs");
const path = require("path");
const lib = require("./lib-berita.js");
const foto = require("./lib-foto-nyambung.js");

const BATAS = Number(process.argv[2] || 40);

/** Inti nama berkas foto. */
function intiFoto(url) {
    return String(url || "").split("?")[0].split("/").pop()
        .replace(/^\d+px-/, "").replace(/\.(jpg|jpeg|png|webp)$/i, "")
        .replace(/[-_ ]*\d+$/, "").replace(/[-_ ]+/g, " ")
        .toLowerCase().trim().slice(0, 50);
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ ISI FOTO KOSONG (batas ${BATAS}) ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,image_url")
        .order("id");

    const tanpaFoto = (semua || []).filter((b) => !b.image_url);

    console.log(`  berita tanpa foto: ${tanpaFoto.length}`);
    if (tanpaFoto.length === 0) { console.log("  ✅ semua sudah berfoto\n"); return; }

    // Kumpulkan foto yang sudah dipakai
    const terpakai = new Set();
    (semua || []).forEach((b) => {
        if (b.image_url) terpakai.add(intiFoto(b.image_url));
        [...String(b.content || "").matchAll(/<img[^>]+src="([^"]+)"/g)].forEach((m) => terpakai.add(intiFoto(m[1])));
    });

    console.log(`  foto terpakai    : ${terpakai.size}`);
    console.log(`  dikerjakan       : ${Math.min(BATAS, tanpaFoto.length)}\n`);

    let dapat = 0, kosong = 0;

    for (const b of tanpaFoto.slice(0, BATAS)) {
        const teksIsi = String(b.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 900);

        let kandidat = [];
        try {
            kandidat = await foto.cariFoto(b.title, teksIsi, { maks: 12 });
        } catch (e) { kandidat = []; }

        const pilih = [];
        for (const f of kandidat) {
            const i = intiFoto(f.url);
            if (terpakai.has(i)) continue;
            terpakai.add(i);
            pilih.push(f);
            if (pilih.length >= 3) break;
        }

        if (pilih.length === 0) {
            kosong++;
            console.log(`  ○ [${b.id}] ${b.title.slice(0, 46)} -- tidak ada foto nyambung`);
            continue;
        }

        // Sisipkan foto ke dalam isi
        const paragraf = String(b.content || "").split(/(?<=<\/p>)\s*/);
        const keluaran = [];
        let noFoto = 0;
        const selang = Math.max(2, Math.floor(paragraf.length / (pilih.length + 1)));

        paragraf.forEach((p, i) => {
            keluaran.push(p);
            if (i > 0 && i % selang === 0 && noFoto < pilih.length) {
                const f = pilih[noFoto++];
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
        }).eq("id", b.id);

        if (error) {
            console.log(`  ❌ [${b.id}] ${error.message.slice(0, 44)}`);
        } else {
            dapat++;
            console.log(`  ✅ [${b.id}] ${b.title.slice(0, 44)} -> ${pilih.length} foto`);
        }

        await new Promise((r) => setTimeout(r, 450));
    }

    // ── Verifikasi ──
    const { data: akhir } = await sb.from("news_articles").select("id,image_url,content");
    const sisaKosong = (akhir || []).filter((b) => !b.image_url).length;
    const duaFoto = (akhir || []).filter((b) => (String(b.content || "").match(/article-inline-image/g) || []).length >= 2).length;

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     dapat foto   : ${dapat}`);
    console.log(`     tetap kosong : ${kosong}`);
    console.log(`     sisa tanpa foto di database: ${sisaKosong}`);
    console.log(`     dengan 2+ foto: ${duaFoto}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
