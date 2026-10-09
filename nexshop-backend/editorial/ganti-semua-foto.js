/*
  GANTI ULANG SEMUA FOTO DENGAN MESIN YANG KETAT
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"
    "smua foto gabole generate harus asli"
    "jika pakai foto gunakan credit"

  MENGAPA SEMUA FOTO DIBUANG LALU DICARI ULANG:

  Audit menemukan banyak foto melenceng, contoh nyata:
    berita "Sega Sonic figure $21.000"  -> foto gedung Google DeepMind
    berita "penumpang pesawat"          -> foto gedung Google DeepMind
    berita "GTA 6 leak"                 -> foto gedung Google DeepMind
    berita "Phantom Blade Zero"         -> foto mainan plastik bintang

  Foto-foto itu berasal dari pencocokan LAMA yang memakai kata kunci umum.
  Memperbaiki satu per satu tidak cukup, karena sumbernya memang salah.
  Jadi seluruh foto lama DIBUANG, lalu dicari ulang dengan aturan ketat:

    1. Topik harus SPESIFIK (nama game, perusahaan, perangkat)
    2. SEMUA kata penting frasa pencarian harus muncul di nama berkas
    3. Gambar AI/render/ilustrasi/logo/diagram TIDAK dipakai
    4. Tidak ada yang lolos -> berita ditulis TANPA foto

  Berita tanpa foto lebih baik daripada berita dengan foto melenceng --
  dan pemilik toko sendiri menyebut foto hanya pendukung.

  YANG TIDAK DISENTUH: 3 berita Xinet/NexShop yang memakai tangkapan layar
  situs resmi, karena itu foto yang paling berhubungan.
*/

const fs = require("fs");
const path = require("path");
const lib = require("./lib-berita.js");
const foto = require("./lib-foto-nyambung.js");
const format = require("./lib-format-berita.js");

// Berita yang fotonya JANGAN diubah (tangkapan situs resmi)
const JANGAN_UBAH = [115, 286, 287];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ GANTI ULANG SEMUA FOTO ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,image_url,image_credit")
        .order("id");

    console.log(`  berita diperiksa: ${(semua || []).length}\n`);

    // ── Cadangan ──
    const cadangan = path.join(__dirname, "cadangan-foto-lama.json");
    fs.writeFileSync(cadangan, JSON.stringify({
        dibuat: new Date().toISOString(),
        berita: (semua || []).map((b) => ({
            id: b.id, title: b.title, image_url: b.image_url, image_credit: b.image_credit,
            jumlahFotoIsi: (String(b.content || "").match(/article-inline-image/g) || []).length
        }))
    }, null, 2), "utf8");
    console.log(`  ✅ cadangan: ${path.basename(cadangan)}\n`);

    let dilewati = 0, tanpaFoto = 0, dapatFoto = 0, gagal = 0;

    for (const b of semua || []) {
        if (JANGAN_UBAH.includes(b.id)) { dilewati++; continue; }

        const teksIsi = String(b.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 900);

        // ── Buang SEMUA foto lama dari isi ──
        let htmlBaru = String(b.content || "")
            .replace(/<figure class="article-inline-image">[\s\S]*?<\/figure>/g, "")
            .replace(/\n{3,}/g, "\n\n");

        // ── Cari foto baru dengan aturan ketat ──
        let pengganti = [];
        try {
            pengganti = await foto.cariFoto(b.title, teksIsi, { maks: 3 });
        } catch (e) { pengganti = []; }

        if (pengganti.length === 0) {
            // Tidak ada yang nyambung -> tanpa foto
            const { error } = await sb.from("news_articles").update({
                content: htmlBaru,
                image_url: null, image_alt: null, image_credit: null, image_source_url: null,
                updated_at: new Date().toISOString()
            }).eq("id", b.id);

            if (error) gagal++; else {
                tanpaFoto++;
                if (tanpaFoto <= 5) console.log(`  ○ [${b.id}] ${b.title.slice(0, 44)} -> tanpa foto (tidak ada yang nyambung)`);
            }
        } else {
            // Sisipkan foto ke dalam isi, di antara bagian
            const paragraf = htmlBaru.split(/(?<=<\/p>)\s*/);
            const keluaran = [];
            let noFoto = 0;
            const selang = Math.max(2, Math.floor(paragraf.length / (pengganti.length + 1)));

            paragraf.forEach((p, i) => {
                keluaran.push(p);
                if (i > 0 && i % selang === 0 && noFoto < pengganti.length) {
                    const f = pengganti[noFoto++];
                    keluaran.push(
                        `<figure class="article-inline-image">` +
                        `<img src="${f.url}" alt="${f.judul}" loading="lazy">` +
                        `<figcaption>${f.judul.replace(/\.(jpg|jpeg|png|webp)$/i, "").replace(/_/g, " ")} ` +
                        `<em>Foto: ${f.kredit} / ${f.lisensi} (Wikimedia Commons)</em></figcaption>` +
                        `</figure>`
                    );
                }
            });

            const utama = pengganti[0];
            const { error } = await sb.from("news_articles").update({
                content: keluaran.join("\n"),
                image_url: utama.url,
                image_alt: utama.judul,
                image_credit: `${utama.kredit} / ${utama.lisensi} (Wikimedia Commons)`,
                image_source_url: utama.halaman,
                updated_at: new Date().toISOString()
            }).eq("id", b.id);

            if (error) gagal++; else {
                dapatFoto++;
                if (dapatFoto <= 5) console.log(`  ● [${b.id}] ${b.title.slice(0, 44)} -> ${pengganti.length} foto`);
            }
        }

        if ((tanpaFoto + dapatFoto) % 25 === 0) {
            console.log(`     ... ${dapatFoto} dapat foto, ${tanpaFoto} tanpa foto`);
        }

        // Jeda supaya tidak dibanjiri permintaan ke Wikimedia
        await new Promise((r) => setTimeout(r, 600));
    }

    // ── Verifikasi ──
    const { data: akhir } = await sb.from("news_articles").select("id,image_url,image_credit,content");
    const berfoto = (akhir || []).filter((b) => b.image_url).length;
    const berkredit = (akhir || []).filter((b) => b.image_url && b.image_credit).length;
    const bersisipan = (akhir || []).filter((b) => (String(b.content || "").match(/article-inline-image/g) || []).length >= 2).length;

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     dilewati (capture) : ${dilewati}`);
    console.log(`     dapat foto baru    : ${dapatFoto}`);
    console.log(`     tanpa foto         : ${tanpaFoto}`);
    console.log(`     gagal              : ${gagal}`);
    console.log(`\n     berita berfoto     : ${berfoto}`);
    console.log(`     dengan 2+ foto     : ${bersisipan}`);
    console.log(`     foto berkredit     : ${berkredit}  (harus sama dengan berfoto)`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
