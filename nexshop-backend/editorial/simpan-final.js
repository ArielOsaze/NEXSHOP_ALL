/*
  SIMPAN BERITA INDONESIA + PERBAIKI YANG BELUM BERFOTO
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "kok jdi berita bahasa inggris sih"
    "dan ini aku nemuoin banyak yg ga muncul fotonya benerin"
    "sama foto berita gabole ada foto yg sama di berita yg beda"
    "kemudian berita dan judul berita gabole pake icon"
    "pembuatnya wajib nexshop editorial"
    "lanjut tambahkan lagi berita up to 500"

  TIGA PEKERJAAN:

  1. SIMPAN berita baru dari tulisan-panjang-id/
  2. ISI FOTO berita lama yang belum punya foto (pakai mesin foto ketat
     + pendaftar supaya tidak ada foto kembar antar berita)
  3. BERSIHKAN icon/emoji dari semua judul

  Semua perubahan dicadangkan lebih dulu.
*/

const fs = require("fs");
const path = require("path");
const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");
const foto = require("./lib-foto-nyambung.js");

const DIR_TULISAN = path.join(__dirname, "tulisan-panjang-id");
const PENULIS = "NexShop Editorial";
const MIN_PANJANG = 1500;

const POLA_ICON = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}\u{FE0F}\u{1F000}-\u{1F2FF}]/gu;

function slugDari(judul) {
    return String(judul || "").toLowerCase()
        .replace(/[^a-z0-9\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 90)
        || `berita-${Date.now()}`;
}

function kunciJudul(j) {
    return String(j || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 60);
}

/** Inti nama berkas foto -- untuk mencegah foto kembar antar berita. */
function intiFoto(url) {
    return String(url || "").split("?")[0].split("/").pop()
        .replace(/^\d+px-/, "").replace(/\.(jpg|jpeg|png|webp)$/i, "")
        .replace(/[-_ ]*\d+$/, "").replace(/[-_ ]+/g, " ")
        .toLowerCase().trim().slice(0, 50);
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ SIMPAN + PERBAIKI ═══\n`);

    // ── Kumpulkan tulisan baru ──
    const berkas = fs.existsSync(DIR_TULISAN)
        ? fs.readdirSync(DIR_TULISAN).filter((f) => f.endsWith(".json")).sort()
        : [];
    const tulisan = [];
    berkas.forEach((f) => {
        try { JSON.parse(fs.readFileSync(path.join(DIR_TULISAN, f), "utf8")).forEach((t) => tulisan.push(t)); } catch (e) {}
    });

    console.log(`  tulisan siap : ${tulisan.length}`);

    // ── Berita yang ada ──
    const { data: sekarang } = await sb.from("news_articles")
        .select("id,title,content,author,image_url,image_credit");

    console.log(`  di database  : ${(sekarang || []).length}\n`);

    // ── Cadangan ──
    const cadangan = path.join(__dirname, "cadangan-sebelum-simpan-id.json");
    fs.writeFileSync(cadangan, JSON.stringify({
        dibuat: new Date().toISOString(), jumlah: (sekarang || []).length, berita: sekarang || []
    }, null, 2), "utf8");
    console.log(`  ✅ cadangan: ${path.basename(cadangan)}\n`);

    const judulAda = new Set((sekarang || []).map((b) => kunciJudul(b.title)));

    // ══ 1. SIMPAN BERITA BARU ══
    console.log(`  ── 1. SIMPAN BERITA BARU ──`);
    let masuk = 0, gagal = 0, ditolakPendek = 0, ditolakKembar = 0;

    for (const t of tulisan) {
        const panjang = format.panjangTeks(t.html);
        if (panjang < MIN_PANJANG) { ditolakPendek++; continue; }

        const kunci = kunciJudul(t.judul);
        if (judulAda.has(kunci)) { ditolakKembar++; continue; }

        const fotoUtama = t.foto && t.foto.length > 0 ? t.foto[0] : null;
        const judulBersih = String(t.judul).replace(POLA_ICON, "").replace(/\s{2,}/g, " ").trim();

        const { data, error } = await sb.from("news_articles").insert({
            title: judulBersih,
            slug: slugDari(judulBersih),
            excerpt: t.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 250),
            content: t.html,
            category: t.kategori || "Teknologi",
            author: PENULIS,
            status: "published",
            published_at: new Date().toISOString(),
            image_url: fotoUtama ? fotoUtama.url : null,
            image_alt: fotoUtama ? fotoUtama.judul : null,
            image_credit: fotoUtama ? `${fotoUtama.kredit} / ${fotoUtama.lisensi} (Wikimedia Commons)` : null,
            image_source_url: fotoUtama ? fotoUtama.halaman : null,
            word_count: t.html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length
        }).select("id").single();

        if (error) { gagal++; continue; }

        judulAda.add(kunci);
        masuk++;

        if (t.tautan) {
            await sb.from("news_sources").insert({
                article_id: data.id,
                source_name: t.media || "Media",
                source_url: t.tautan,
                source_title: t.judul,
                notes: "Bahan mentah; isi ditulis ulang oleh NexShop Editorial."
            });
        }

        if (masuk % 25 === 0) console.log(`     ${masuk} masuk...`);
    }

    console.log(`     ✅ masuk: ${masuk} | ditolak pendek: ${ditolakPendek} | kembar: ${ditolakKembar} | gagal: ${gagal}\n`);

    // ══ 2. ISI FOTO YANG KOSONG ══
    console.log(`  ── 2. ISI FOTO BERITA YANG BELUM PUNYA ──`);

    const { data: semua } = await sb.from("news_articles").select("id,title,content,image_url");
    const tanpaFoto = (semua || []).filter((b) => !b.image_url);

    console.log(`     berita tanpa foto: ${tanpaFoto.length}`);

    // Kumpulkan foto yang sudah dipakai supaya tidak kembar
    const terpakai = new Set();
    (semua || []).forEach((b) => {
        if (b.image_url) terpakai.add(intiFoto(b.image_url));
        [...String(b.content || "").matchAll(/<img[^>]+src="([^"]+)"/g)].forEach((m) => terpakai.add(intiFoto(m[1])));
    });
    console.log(`     foto sudah terpakai: ${terpakai.size}\n`);

    let dapat = 0, tetapKosong = 0;

    for (const b of tanpaFoto) {
        const teksIsi = String(b.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 900);

        let kandidat = [];
        try {
            kandidat = await foto.cariFoto(b.title, teksIsi, { maks: 9 });
        } catch (e) { kandidat = []; }

        // Saring foto yang sudah dipakai berita lain
        const pilih = [];
        for (const f of kandidat) {
            const i = intiFoto(f.url);
            if (terpakai.has(i)) continue;
            terpakai.add(i);
            pilih.push(f);
            if (pilih.length >= 3) break;
        }

        if (pilih.length === 0) { tetapKosong++; continue; }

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

        if (!error) {
            dapat++;
            if (dapat <= 6) console.log(`     ✅ [${b.id}] ${b.title.slice(0, 44)} -> ${pilih.length} foto`);
        }
        await new Promise((r) => setTimeout(r, 550));
    }

    console.log(`     ✅ dapat foto: ${dapat} | tetap kosong: ${tetapKosong}\n`);

    // ══ 3. BERSIHKAN ICON DARI JUDUL ══
    console.log(`  ── 3. BERSIHKAN ICON DARI JUDUL ──`);

    const { data: judulSemua } = await sb.from("news_articles").select("id,title");
    let iconDibersihkan = 0;

    for (const b of judulSemua || []) {
        if (!POLA_ICON.test(b.title)) continue;
        const bersih = b.title.replace(POLA_ICON, "").replace(/\s{2,}/g, " ").trim();
        const { error } = await sb.from("news_articles").update({ title: bersih }).eq("id", b.id);
        if (!error) { iconDibersihkan++; console.log(`     ✅ ${b.title.slice(0, 46)} -> ${bersih.slice(0, 46)}`); }
    }
    console.log(`     ✅ dibersihkan: ${iconDibersihkan}\n`);

    // ══ VERIFIKASI ══
    const { data: akhir } = await sb.from("news_articles").select("id,title,content,author,image_url,image_credit");
    const total = (akhir || []).length;
    const panjangArr = (akhir || []).map((b) => format.panjangTeks(b.content)).sort((a, b) => a - b);
    const berfoto = (akhir || []).filter((b) => b.image_url).length;
    const duaFoto = (akhir || []).filter((b) => (String(b.content || "").match(/article-inline-image/g) || []).length >= 2).length;
    const berIcon = (akhir || []).filter((b) => POLA_ICON.test(b.title)).length;

    // Periksa foto kembar
    const hitungInti = {};
    (akhir || []).forEach((b) => {
        if (b.image_url) {
            const i = intiFoto(b.image_url);
            hitungInti[i] = (hitungInti[i] || 0) + 1;
        }
    });
    const kembar = Object.values(hitungInti).filter((n) => n > 1).length;

    const hitungPenulis = {};
    (akhir || []).forEach((b) => { hitungPenulis[b.author || "(kosong)"] = (hitungPenulis[b.author || "(kosong)"] || 0) + 1; });

    console.log(`  ═══ HASIL AKHIR ═══`);
    console.log(`     total berita     : ${total}`);
    console.log(`     panjang tengah   : ${panjangArr[Math.floor(total / 2)]} karakter`);
    console.log(`     terpendek        : ${panjangArr[0]}`);
    console.log(`     di bawah 1500    : ${panjangArr.filter((p) => p < 1500).length}`);
    console.log(`     berfoto          : ${berfoto}`);
    console.log(`     dengan 2+ foto   : ${duaFoto}`);
    console.log(`     foto kembar      : ${kembar}  (harus 0)`);
    console.log(`     judul bericon    : ${berIcon}  (harus 0)`);
    console.log(`\n     penulis:`);
    Object.entries(hitungPenulis).sort((a, b) => b[1] - a[1]).forEach(([n, c]) =>
        console.log(`       ${String(c).padStart(4)}  ${n}`));
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
