const fs = require("fs");
const path = require("path");
const sb = require("../config/db");
const {
    decodeUrl,
    collectImageHashes,
    savePhoto,
    escapeHtml
} = require("./lib-gambar-berita");

const MODE_UJI = process.argv[2] === "uji";
const AKAR = path.resolve(__dirname, "..", "..");
const FOLDER_HASIL = path.join(AKAR, "tmp", "tulis");
const FOLDER_FOTO = MODE_UJI
    ? path.join(AKAR, "tmp", "berita-100-uji")
    : path.join(AKAR, "nexshop-frontend", "images");
const FOLDER_IMAGE_LAMA = path.join(AKAR, "nexshop-frontend", "images");
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/u;
const MEDIA = /(one esports|kincir|gamebrott|hybrid\.co|revival ?tv|esportsnesia|selular|gizmologi|jagat ?review|dilansir|melansir|mengutip dari)/i;

function slugDari(judul) {
    return String(judul || "")
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[^a-z0-9\s-]/g, "")
        .trim()
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 100);
}

function bacaHasil() {
    const files = fs.readdirSync(FOLDER_HASIL).filter(name => /^hasil-\d+\.json$/.test(name));
    const rows = files.flatMap(name => JSON.parse(fs.readFileSync(path.join(FOLDER_HASIL, name), "utf8")));
    const unik = new Map();
    for (const row of rows) {
        if (row && Number.isInteger(row.indeks) && !unik.has(row.indeks)) unik.set(row.indeks, row);
    }
    return [...unik.values()].sort((a, b) => a.indeks - b.indeks);
}

function validasi(row, bahan, judulAda, slugAda, sumberAda) {
    const alasan = [];
    const paragraf = Array.isArray(row.paragraf)
        ? row.paragraf.map(value => String(value || "").trim()).filter(Boolean)
        : [];
    const teks = paragraf.join(" ");
    const kata = teks.split(/\s+/).filter(Boolean).length;
    const judul = String(row.judul || "").replace(/[\u201C\u201D"]/g, "").replace(/\s+/g, " ").trim();
    const kunciJudul = judul.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const foto = Array.isArray(row.foto) ? row.foto.filter(item => item && item.url) : [];
    const urlBoleh = new Set([bahan.gambar, ...(bahan.galeri || [])].filter(Boolean).map(decodeUrl));

    if (!bahan) alasan.push("bahan tidak ditemukan");
    if (paragraf.length < 6) alasan.push("paragraf kurang dari 6");
    if (kata < 300 || kata > 600) alasan.push("jumlah kata " + kata);
    if (judul.length < 25 || judul.length > 120) alasan.push("panjang judul");
    if (EMOJI.test(judul) || EMOJI.test(teks)) alasan.push("ada emoji");
    if (/[\u2013\u2014]/.test(judul + " " + teks)) alasan.push("ada em dash");
    if (MEDIA.test(judul + " " + teks)) alasan.push("menyebut media sumber");
    if (judulAda.has(kunciJudul)) alasan.push("judul sudah ada");
    if (sumberAda.has(String(row.link || bahan.link || "").replace(/\/$/, ""))) alasan.push("sumber sudah ada");
    if (foto.length < 1 || foto.length > 3) alasan.push("jumlah foto " + foto.length);
    if (foto.some(item => !urlBoleh.has(decodeUrl(item.url)))) alasan.push("URL foto bukan dari bahan");
    if (foto.some(item => !String(item.alt || "").trim() || !String(item.caption || "").trim())) alasan.push("caption/alt kosong");

    let slug = slugDari(judul);
    if (!slug) alasan.push("slug kosong");
    if (slugAda.has(slug)) slug = slug.slice(0, 86) + "-" + String(row.indeks + 1).padStart(3, "0");
    if (slugAda.has(slug)) alasan.push("slug bentrok");
    return { alasan, paragraf, teks, kata, judul, slug, foto };
}

function htmlArtikel(paragraf, foto) {
    const bagian = paragraf.map(value => "<p>" + escapeHtml(value) + "</p>");
    const tambahan = foto.slice(1);
    const posisi = tambahan.length > 1 ? [2, 5] : [3];
    tambahan.forEach((item, index) => {
        const figure = '<figure class="article-inline-image">'
            + '<img src="' + escapeHtml(item.file) + '" alt="' + escapeHtml(item.alt)
            + '" width="1600" height="900" loading="lazy">'
            + '<figcaption>' + escapeHtml(item.caption) + '. Foto: ' + escapeHtml(item.credit) + '.</figcaption>'
            + '</figure>';
        bagian.splice(Math.min(posisi[index], bagian.length), 0, figure);
    });
    return bagian.join("\n");
}

(async () => {
    console.log(MODE_UJI ? "UJI 100 BERITA: foto diunduh ke tmp, database tidak diubah" : "SIMPAN 100 BERITA");
    const hasil = bacaHasil();
    console.log("hasil tulisan:", hasil.length);
    if (hasil.length !== 100) throw new Error("Hasil harus tepat 100, ditemukan " + hasil.length);

    const bahan = JSON.parse(fs.readFileSync(path.join(FOLDER_HASIL, "pilihan-100.json"), "utf8"));
    const { data: ada, error: errorBaca } = await sb.from("news_articles").select("title,slug,image_source_url");
    if (errorBaca) throw errorBaca;
    const judulAda = new Set((ada || []).map(item => String(item.title || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()));
    const slugAda = new Set((ada || []).map(item => item.slug));
    const sumberAda = new Set((ada || []).map(item => String(item.image_source_url || "").replace(/\/$/, "")));

    const siap = [];
    const ditolak = [];
    for (const row of hasil) {
        const source = bahan.find(item => item.indeks === row.indeks);
        const cek = validasi(row, source, judulAda, slugAda, sumberAda);
        if (cek.alasan.length) {
            ditolak.push({ indeks: row.indeks, judul: row.judul, alasan: cek.alasan });
            continue;
        }
        judulAda.add(cek.judul.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim());
        slugAda.add(cek.slug);
        sumberAda.add(String(row.link || source.link).replace(/\/$/, ""));
        siap.push({ ...row, ...cek, bahan: source });
    }
    console.log("lolos validasi:", siap.length, "ditolak:", ditolak.length);
    if (ditolak.length) console.log(ditolak.slice(0, 12));

    const hashes = collectImageHashes(FOLDER_IMAGE_LAMA);
    const laporan = [];
    let fotoGagal = 0;

    for (const row of siap) {
        const fotoSiap = [];
        for (let index = 0; index < row.foto.length; index += 1) {
            const item = row.foto[index];
            const nama = "berita-20261130-" + String(row.indeks + 1).padStart(3, "0") + "-" + String.fromCharCode(97 + index) + ".jpg";
            const tujuan = path.join(FOLDER_FOTO, nama);
            try {
                const hasilFoto = await savePhoto(item.url, tujuan, hashes);
                if (!hasilFoto.ok) throw new Error(hasilFoto.duplicate ? "foto kembar: " + hasilFoto.duplicate : "gagal");
                fotoSiap.push({
                    ...item,
                    file: "/images/" + nama,
                    credit: row.sumber,
                    width: hasilFoto.width,
                    height: hasilFoto.height
                });
            } catch (error) {
                fotoGagal += 1;
                laporan.push({ indeks: row.indeks, judul: row.judul, foto: index + 1, hasil: error.message });
            }
        }
        row.fotoSiap = fotoSiap;
        if (!fotoSiap.length) row.alasanGambar = "tidak ada foto valid";
    }

    const siapSimpan = siap.filter(row => row.fotoSiap.length);
    console.log("siap dengan foto:", siapSimpan.length, "foto gagal/kembar:", fotoGagal);
    fs.writeFileSync(path.join(AKAR, "tmp", MODE_UJI ? "laporan-uji-100.json" : "laporan-simpan-100.json"), JSON.stringify({ siap: siapSimpan, ditolak, laporan }, null, 2));

    if (MODE_UJI) {
        console.log("mode uji: tidak ada database yang diubah");
        return;
    }

    let sukses = 0;
    for (const row of siapSimpan) {
        const tanggal = new Date(row.bahan.tanggal);
        const publishedAt = !isNaN(tanggal.getTime()) && tanggal.getTime() < Date.now()
            ? tanggal.toISOString()
            : new Date().toISOString();
        const utama = row.fotoSiap[0];
        const { error } = await sb.from("news_articles").insert({
            title: row.judul,
            slug: row.slug,
            content: htmlArtikel(row.paragraf, row.fotoSiap),
            excerpt: String(row.ringkas || row.paragraf[0]).slice(0, 300),
            author: "NexShop Editorial",
            category: row.kategori,
            status: "published",
            tags: row.tags || [],
            keywords: row.tags || [],
            seo_title: row.judul,
            seo_description: String(row.ringkas || row.paragraf[0]).slice(0, 160),
            image_url: utama.file,
            image_alt: utama.alt,
            image_credit: "Foto: " + utama.credit + " — diolah NexShop Editorial",
            image_source_url: row.link,
            word_count: row.kata,
            published_at: publishedAt
        });
        if (error) {
            laporan.push({ indeks: row.indeks, judul: row.judul, hasil: "database: " + error.message });
            console.log("GAGAL", row.indeks, error.message);
        } else {
            sukses += 1;
            console.log("SIMPAN", row.indeks + 1, row.judul.slice(0, 70));
        }
        await new Promise(resolve => setTimeout(resolve, 120));
    }
    fs.writeFileSync(path.join(AKAR, "tmp", "laporan-simpan-100.json"), JSON.stringify({ sukses, siap: siapSimpan, ditolak, laporan }, null, 2));
    console.log("selesai:", sukses, "dari", siapSimpan.length);
})().catch(error => {
    console.error(error.stack || error.message);
    process.exitCode = 1;
});
