/*
  AUDIT ULANG SEMUA FOTO BERITA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"
    "smua foto gabole generate harus asli"

  MASALAH: 305 berita sudah tersimpan, tapi pencocokan foto saat itu masih
  memakai aturan lama yang longgar. Terbukti ada yang melenceng:
    berita "Phantom Blade Zero" (game aksi) -> foto benda plastik bintang

  Skrip ini memeriksa ULANG setiap foto yang sudah tersimpan:
    - apakah kata kunci topiknya benar-benar muncul di nama berkas foto
    - apakah berkasnya bukan gambar AI/render/ilustrasi
    - apakah kreditnya ada

  Foto yang tidak lolos DIGANTI dengan yang benar, atau DIHAPUS dari berita
  kalau tidak ada pengganti yang layak. Berita tanpa foto lebih baik
  daripada berita dengan foto melenceng.
*/

const fs = require("fs");
const path = require("path");
const lib = require("./lib-berita.js");
const foto = require("./lib-foto-nyambung.js");
const format = require("./lib-format-berita.js");

/** Ambil nama berkas dari URL foto. */
function namaBerkas(url) {
    try {
        const u = String(url).split("?")[0];
        const bagian = u.split("/");
        return decodeURIComponent(bagian[bagian.length - 1] || "");
    } catch (e) { return ""; }
}

/** Periksa apakah nama berkas foto nyambung dengan berita. */
function fotoNyambung(judul, isi, urlFoto) {
    const nama = namaBerkas(urlFoto).toLowerCase().replace(/_/g, " ");
    if (!nama) return false;

    // Kata kunci topik berita
    const kk = foto.kataKunciUntuk(judul, isi);
    if (kk.length === 0) return false;

    // Setiap frasa: semua kata pentingnya harus ada di nama berkas
    for (const frasa of kk) {
        const dituntut = frasa.toLowerCase().split(/\s+/)
            .filter((k) => k.length > 3 && !["video", "game", "computer", "technology", "digital"].includes(k));
        const tuntut = dituntut.length ? dituntut : frasa.toLowerCase().split(/\s+/).filter((k) => k.length > 3);
        if (tuntut.length && tuntut.every((k) => nama.includes(k))) return true;
    }

    // Nama berkas juga boleh memuat kata dari judul berita itu sendiri
    const kataJudul = judul.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/)
        .filter((k) => k.length > 5);
    const cocokJudul = kataJudul.filter((k) => nama.includes(k)).length;
    if (cocokJudul >= 2) return true;

    return false;
}

/** Apakah nama berkas menandakan gambar buatan, bukan foto asli? */
function bukanFotoAsli(urlFoto) {
    const n = namaBerkas(urlFoto).toLowerCase();
    const penanda = ["dall-e", "dalle", "midjourney", "generated", "render", "cgi",
        "digital art", "illustration", "drawing", "painting", "vector",
        "clipart", "logo", "screenshot", "mockup", "diagram", "chart", "graph",
        "map", "poster", "scan", "document", "page1-"];
    return penanda.some((p) => n.includes(p));
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ AUDIT ULANG SEMUA FOTO ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,image_url,image_credit");

    console.log(`  berita diperiksa: ${(semua || []).length}\n`);

    let melenceng = 0, bukanAsli = 0, tanpaKredit = 0, diganti = 0, dihapus = 0, aman = 0;

    for (const b of semua || []) {
        const teksIsi = format.panjangTeks(b.content) > 0
            ? String(b.content).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 800)
            : "";

        // Kumpulkan semua foto di berita ini (foto utama + foto sisipan)
        const fotoDiIsi = [...String(b.content || "").matchAll(/<img[^>]+src="([^"]+)"/g)].map((m) => m[1]);
        const semuaFoto = [...new Set([b.image_url, ...fotoDiIsi].filter(Boolean))];

        if (semuaFoto.length === 0) continue;

        let adaMasalah = false;

        for (const url of semuaFoto) {
            if (bukanFotoAsli(url)) {
                bukanAsli++;
                adaMasalah = true;
                console.log(`  ❌ BUKAN FOTO ASLI  [${b.id}] ${b.title.slice(0, 42)}`);
                console.log(`     ${namaBerkas(url).slice(0, 70)}`);
                continue;
            }

            if (!fotoNyambung(b.title, teksIsi, url)) {
                melenceng++;
                adaMasalah = true;
                console.log(`  ❌ MELENCENG  [${b.id}] ${b.title.slice(0, 42)}`);
                console.log(`     foto: ${namaBerkas(url).slice(0, 70)}`);
            }
        }

        if (b.image_url && !b.image_credit) {
            tanpaKredit++;
            adaMasalah = true;
        }

        if (adaMasalah) {
            // Coba cari pengganti yang benar
            let pengganti = [];
            try {
                pengganti = await foto.cariFoto(b.title, teksIsi, { maks: 3 });
            } catch (e) {}

            if (pengganti.length > 0) {
                // Ganti foto utama + foto sisipan di dalam isi
                let htmlBaru = String(b.content || "");
                let n = 0;
                htmlBaru = htmlBaru.replace(/<figure class="article-inline-image">[\s\S]*?<\/figure>/g, () => {
                    if (n >= pengganti.length) return "";
                    const f = pengganti[n++];
                    return `<figure class="article-inline-image">` +
                        `<img src="${f.url}" alt="${f.judul}" loading="lazy">` +
                        `<figcaption>${f.judul.replace(/\.(jpg|jpeg|png|webp)$/i, "").replace(/_/g, " ")} <em>Foto: ${f.kredit} / ${f.lisensi} (Wikimedia Commons)</em></figcaption>` +
                        `</figure>`;
                });

                const utama = pengganti[0];
                const { error } = await sb.from("news_articles").update({
                    content: htmlBaru,
                    image_url: utama.url,
                    image_alt: utama.kredit,
                    image_credit: `${utama.kredit} / ${utama.lisensi} (Wikimedia Commons)`,
                    image_source_url: utama.halaman,
                    updated_at: new Date().toISOString()
                }).eq("id", b.id);

                if (!error) {
                    diganti++;
                    console.log(`     ✅ diganti dengan: ${namaBerkas(utama.url).slice(0, 56)}`);
                }
            } else {
                // Tidak ada pengganti layak -> buang fotonya
                let htmlBaru = String(b.content || "").replace(/<figure class="article-inline-image">[\s\S]*?<\/figure>/g, "");
                await sb.from("news_articles").update({
                    content: htmlBaru,
                    image_url: null,
                    image_alt: null,
                    image_credit: null,
                    image_source_url: null,
                    updated_at: new Date().toISOString()
                }).eq("id", b.id);
                dihapus++;
                console.log(`     ✅ foto dibuang (tidak ada pengganti yang nyambung)`);
            }
            console.log("");
            await new Promise((r) => setTimeout(r, 500));
        } else {
            aman++;
        }
    }

    // ── Verifikasi akhir ──
    const { data: akhir } = await sb.from("news_articles").select("id,title,content,image_url,image_credit");
    const berfoto = (akhir || []).filter((b) => b.image_url).length;
    const adaSisipan = (akhir || []).filter((b) => /article-inline-image/.test(b.content || "")).length;
    const adaKredit = (akhir || []).filter((b) => b.image_url && b.image_credit).length;

    console.log(`  ═══ HASIL AUDIT ═══`);
    console.log(`     foto melenceng     : ${melenceng}`);
    console.log(`     bukan foto asli    : ${bukanAsli}`);
    console.log(`     tanpa kredit       : ${tanpaKredit}`);
    console.log(`     diganti            : ${diganti}`);
    console.log(`     foto dibuang       : ${dihapus}`);
    console.log(`     sudah benar        : ${aman}`);
    console.log(`\n     berita berfoto utama: ${berfoto}`);
    console.log(`     berita berfoto isi  : ${adaSisipan}`);
    console.log(`     foto utama berkredit: ${adaKredit}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
