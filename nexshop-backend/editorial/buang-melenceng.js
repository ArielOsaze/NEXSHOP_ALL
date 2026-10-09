/*
  BUANG FOTO YANG MELENCENG
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"

  MASALAH YANG DITEMUKAN (nyata, dari pemeriksaan satu per satu):

    [803] "OT Group Dukung PRJ Surabaya"
          -> foto "Calidris alba group"        (burung; cocok kata "group")
    [804] "Anak Buah Bahlil Sebut Putusan MK"
          -> foto "Es buah dengan buah naga"   (cocok kata "buah")
    [805] "Makin Canggih Teknologi Water Heater"
          -> foto "Jalan Teknologi, Kota Damansara" (nama jalan!)
    [808] "Feri Amsari Sebut Putusan MK"
          -> foto "Shri Hanuman Temple, Aamsari"    (nama mirip)
    [825] "HP Makin Ngebut, Ruang Keluarga..."
          -> foto "Xbox-console"               ("HP" = handphone, bukan konsol)

  SEBABNYA: kata dari judul dicocokkan ke nama berkas foto TANPA memahami
  artinya. Kata umum seperti "group", "buah", "teknologi" cocok ke apa saja;
  nama diri seperti "Amsari" cocok ke nama kuil.

  PERBAIKAN: foto yang terbukti melenceng DIBUANG. Berita tetap ditulis
  lengkap, hanya tanpa foto. Pemilik toko sendiri menyebut foto hanya
  pendukung -- dan foto yang salah lebih buruk daripada tidak ada foto.

  Untuk berita yang masih bisa dicarikan foto tepat, dicari dengan kata
  kunci yang DITENTUKAN MANUAL.
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");
const foto = require("./lib-foto-nyambung.js");

// Berita yang fotonya melenceng, beserta kata kunci pengganti (kalau ada).
// kunci: null artinya buang saja fotonya.
const PERBAIKI = [
    { id: 803, sebab: "foto burung 'Calidris alba group' -- cocok kata 'group' saja",
      kunci: ["Surabaya city Indonesia", "Jakarta Fair exhibition"] },
    { id: 804, sebab: "foto es buah -- cocok kata 'buah' saja",
      kunci: ["Mahkamah Konstitusi Indonesia", "Indonesian court building"] },
    { id: 805, sebab: "foto jalan bernama 'Teknologi' -- nama jalan, bukan teknologinya",
      kunci: ["water heater appliance", "home appliance bathroom"] },
    { id: 808, sebab: "foto kuil 'Aamsari' -- nama mirip, bukan orangnya",
      kunci: ["Mahkamah Konstitusi Indonesia", "Indonesian court building"] },
    { id: 825, sebab: "foto Xbox -- 'HP' di judul berarti handphone, bukan konsol",
      kunci: ["smartphone mobile phone", "family living room television"] },
    { id: 814, sebab: "foto Wiki Loves Africa -- tidak berkaitan dengan penyimpanan",
      kunci: ["hard disk drive storage", "computer storage memory"] },
    { id: 813, sebab: "foto media sosial -- tidak berkaitan dengan game Yoko Taro",
      kunci: ["video game developer studio", "game design workspace"] },
    { id: 824, sebab: "foto orang -- tidak berkaitan dengan Pokemon TCG",
      kunci: ["Pokemon trading card game", "trading card game collection"] },
    { id: 828, sebab: "foto jabatan kerja raya -- tidak berkaitan dengan video AI",
      kunci: ["video editing workstation", "artificial intelligence video"] }
];

function intiFoto(url) {
    return String(url || "").split("?")[0].split("/").pop()
        .replace(/^\d+px-/, "").replace(/\.(jpg|jpeg|png|webp)$/i, "")
        .replace(/[-_ ]*\d+$/, "").replace(/[-_ ]+/g, " ")
        .toLowerCase().replace(/%2c|%26|%28|%29/g, " ").replace(/\s+/g, " ").trim().slice(0, 45);
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ BUANG FOTO MELENCENG ═══\n`);

    // Foto yang sudah dipakai
    const { data: semua } = await sb.from("news_articles").select("id,title,content,image_url");
    const terpakai = new Set();
    (semua || []).forEach((b) => {
        if (b.image_url) terpakai.add(intiFoto(b.image_url));
        [...String(b.content || "").matchAll(/<img[^>]+src="([^"]+)"/g)].forEach((m) => terpakai.add(intiFoto(m[1])));
    });

    let diganti = 0, dibuang = 0;

    for (const p of PERBAIKI) {
        const b = (semua || []).find((x) => x.id === p.id);
        if (!b) { console.log(`  ⏭  [${p.id}] tidak ada\n`); continue; }

        console.log(`  ── [${p.id}] ${b.title.slice(0, 50)}`);
        console.log(`     ${p.sebab}`);

        // Buang foto lama dari daftar terpakai
        if (b.image_url) terpakai.delete(intiFoto(b.image_url));

        // Cari pengganti dengan kata kunci manual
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
            // Tidak ada pengganti -> buang fotonya
            const htmlBaru = String(b.content || "")
                .replace(/<figure class="article-inline-image">[\s\S]*?<\/figure>/g, "")
                .replace(/\n{3,}/g, "\n\n");

            const { error } = await sb.from("news_articles").update({
                content: htmlBaru,
                image_url: null, image_alt: null, image_credit: null, image_source_url: null,
                updated_at: new Date().toISOString()
            }).eq("id", p.id);

            if (!error) {
                dibuang++;
                console.log(`     ○ foto dibuang (tidak ada pengganti yang tepat)`);
                console.log(`       panjang isi tetap: ${format.panjangTeks(htmlBaru)} karakter\n`);
            }
        } else {
            let htmlBaru = String(b.content || "");
            let n = 0;
            const adaFigure = /<figure class="article-inline-image"/.test(htmlBaru);

            if (adaFigure) {
                htmlBaru = htmlBaru.replace(/<figure class="article-inline-image">[\s\S]*?<\/figure>/g, () => {
                    if (n >= pilih.length) return "";
                    const f = pilih[n++];
                    return `<figure class="article-inline-image">` +
                        `<img src="${f.url}" alt="${f.judul}" loading="lazy">` +
                        `<figcaption>${f.judul.replace(/\.(jpg|jpeg|png|webp)$/i, "").replace(/_/g, " ")} ` +
                        `<em>Foto: ${f.kredit} / ${f.lisensi} (Wikimedia Commons)</em></figcaption>` +
                        `</figure>`;
                });
            } else {
                const paragraf = htmlBaru.split(/(?<=<\/p>)\s*/);
                const keluaran = [];
                const selang = Math.max(2, Math.floor(paragraf.length / (pilih.length + 1)));
                paragraf.forEach((p2, i) => {
                    keluaran.push(p2);
                    if (i > 0 && i % selang === 0 && n < pilih.length) {
                        const f = pilih[n++];
                        keluaran.push(`<figure class="article-inline-image">` +
                            `<img src="${f.url}" alt="${f.judul}" loading="lazy">` +
                            `<figcaption>${f.judul.replace(/\.(jpg|jpeg|png|webp)$/i, "").replace(/_/g, " ")} ` +
                            `<em>Foto: ${f.kredit} / ${f.lisensi} (Wikimedia Commons)</em></figcaption>` +
                            `</figure>`);
                    }
                });
                htmlBaru = keluaran.join("\n");
            }

            const utama = pilih[0];
            const { error } = await sb.from("news_articles").update({
                content: htmlBaru,
                image_url: utama.url,
                image_alt: utama.judul,
                image_credit: `${utama.kredit} / ${utama.lisensi} (Wikimedia Commons)`,
                image_source_url: utama.halaman,
                updated_at: new Date().toISOString()
            }).eq("id", p.id);

            if (!error) {
                diganti++;
                pilih.forEach((f) => console.log(`     ✅ ${f.judul.slice(0, 56)}`));
                console.log("");
            }
        }

        await new Promise((r) => setTimeout(r, 600));
    }

    // ── Verifikasi ──
    const { data: akhir } = await sb.from("news_articles").select("id,content,image_url");
    const hitungInti = {};
    (akhir || []).forEach((b) => {
        if (b.image_url) { const i = intiFoto(b.image_url); hitungInti[i] = (hitungInti[i] || 0) + 1; }
    });

    console.log(`  ═══ HASIL ═══`);
    console.log(`     diganti : ${diganti}`);
    console.log(`     dibuang : ${dibuang}`);
    console.log(`     total berita : ${(akhir || []).length}`);
    console.log(`     berfoto      : ${(akhir || []).filter((b) => b.image_url).length}`);
    console.log(`     foto kembar  : ${Object.values(hitungInti).filter((n) => n > 1).length}`);
    console.log(`     terpendek    : ${Math.min(...(akhir || []).map((b) => format.panjangTeks(b.content)))}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
