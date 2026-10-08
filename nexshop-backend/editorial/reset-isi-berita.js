/*
  RESET & ISI ULANG PORTAL BERITA
  ═══════════════════════════════════════════════════════════════════════

  Menjalankan permintaan pemilik toko:
    1. RESET: hapus berita lama (gambar buatan, isi pendek, tanpa kredit)
    2. ISI: berita NYATA dari RSS resmi, isi PENUH, foto berlisensi, KREDIT

  Diukur sebelumnya:
    - 110 berita lama, 90 di antaranya di bawah 1.500 karakter
    - source_name KOSONG di semua 110 (tidak ada kredit)
    - gambar: kartu grafis buatan, bukan foto
  Backup sudah dibuat lebih dulu (lihat backup-berita/).

  PEMAKAIAN (di server, dari dalam nexshop-backend):
    node reset-isi-berita.js --hitung        # lihat berapa berita tersedia
    node reset-isi-berita.js --isi 120       # reset + isi 120 berita
    node reset-isi-berita.js --isi 120 --jangan-hapus   # tambah tanpa hapus
*/

const path = require("path");
const lib = require("./lib-berita.js");
const isiArtikel = require("./lib-isi-artikel.js");

// ── Kumpulkan berita dari SEMUA sumber RSS ──────────────────────────────
async function kumpulkan() {
    const semua = [];
    const dilihat = new Set();

    // ── Berita Xinet lebih dulu ──
    // Ditulis dari fakta yang bisa diverifikasi di situs resminya, dengan
    // tautan sumber. Feed berita umum tidak memuat berita tentang Xinet,
    // jadi bagian ini disiapkan khusus.
    for (const x of lib.XINET) {
        const teks = x.fakta.join(" ");
        const link = x.sumberUrl;
        if (dilihat.has(link)) continue;
        dilihat.add(link);
        semua.push({
            judul: x.judul,
            link,
            pubDate: new Date().toISOString(),
            isi: teks,
            sumber: x.sumberNama,
            kategori: x.kategori,
            fakta: x.fakta,          // sudah lengkap, tidak perlu ambil isi penuh
            ringkasSiap: x.ringkas
        });
    }
    console.log(`    Xinet: ${lib.XINET.length} berita (fakta dari situs resmi)`);

    // ── Berita dari feed RSS ──
    for (const s of lib.SUMBER) {
        try {
            const item = await lib.ambilDariRss(s);
            let baru = 0;
            for (const a of item) {
                if (dilihat.has(a.link)) continue;   // buang duplikat
                dilihat.add(a.link);
                semua.push(a);
                baru++;
            }
            console.log(`    ${s.nama} [${s.kategori}]: ${baru} berita`);
        } catch (e) {
            console.log(`    ${s.nama} [${s.kategori}]: GAGAL - ${e.message}`);
        }
    }
    return semua;
}

// ── Buat baris siap-simpan untuk tabel news_articles ────────────────────
function buatBaris(a, foto, isiPenuh) {
    const sekarang = new Date().toISOString();
    const slug = lib.slugDari(a.judul);
    const isiHtml = isiPenuh
        ? isiPenuh.split(/(?<=[.!?])\s+/).reduce((ak, kal) => {
            if ((ak.sekarang + " " + kal).length > 420 && ak.sekarang) {
                ak.paragraf.push(ak.sekarang.trim()); ak.sekarang = kal;
            } else ak.sekarang = ak.sekarang ? ak.sekarang + " " + kal : kal;
            return ak;
        }, { paragraf: [], sekarang: "" })
        : null;

    let konten;
    if (isiHtml) {
        if (isiHtml.sekarang.trim()) isiHtml.paragraf.push(isiHtml.sekarang.trim());
        konten = isiHtml.paragraf.map((p) => "<p>" + p + "</p>").join("\n");
    } else {
        konten = "<p>" + a.isi + "</p>";
    }

    // Ringkasan: 2 kalimat pertama, maksimal 240 karakter
    const kalimat = a.isi.split(/(?<=[.!?])\s+/);
    const ringkas = (kalimat.slice(0, 2).join(" ") || a.isi).slice(0, 240);

    // Kredit foto: tulis LENGKAP -- nama, lisensi, dan tautan halamannya.
    // Ini syarat lisensi CC: atribusi harus jelas.
    const kreditFoto = foto
        ? `${foto.kredit} · ${foto.lisensi} · Wikimedia Commons`
        : "Foto: Wikimedia Commons";

    const baris = {
        slug,
        title: a.judul,
        excerpt: ringkas,
        content: konten,
        category: a.kategori,
        tags: [a.kategori, "NexShop", a.sumber].filter(Boolean),
        author: a.sumber,
        status: "published",
        published_at: a.pubDate ? new Date(a.pubDate).toISOString() : sekarang,
        created_at: sekarang,
        updated_at: sekarang,
        image_url: foto ? foto.url : null,
        image_credit: kreditFoto,
        seo_title: a.judul.slice(0, 70),
        seo_description: ringkas.slice(0, 160),
        keywords: [a.kategori, "esports", "teknologi", "gaming", "NexShop"],
        view_count: 0,
        is_featured: false,
        is_pinned: false,
        word_count: konten.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length
    };

    return { baris, sumber: { nama: a.sumber, url: a.link, judul: a.judul, waktu: a.pubDate }, foto };
}

// ── Jalankan ────────────────────────────────────────────────────────────
(async () => {
    const arg = process.argv.slice(2);
    const mauIsi = arg.includes("--isi") ? Number(arg[arg.indexOf("--isi") + 1]) || 120 : 0;
    const hitungSaja = arg.includes("--hitung");
    const janganHapus = arg.includes("--jangan-hapus");

    console.log("\n  ═══ KUMPULKAN BERITA DARI SUMBER RESMI ═══");
    const semua = await kumpulkan();
    console.log(`\n    TOTAL (setelah buang duplikat): ${semua.length} berita`);

    if (hitungSaja || !mauIsi) {
        console.log("\n    (mode hitung saja -- tidak ada yang disimpan)");
        console.log("    Untuk mengisi: node reset-isi-berita.js --isi 120\n");
        return;
    }

    const target = Math.min(mauIsi, semua.length);
    console.log(`\n  ═══ AMBIL ISI PENUH + FOTO (${target} berita) ═══`);
    console.log("    jeda 1,2 detik antar permintaan supaya tidak membebani sumber\n");

    const siap = [];
    for (let i = 0; i < target; i++) {
        const a = semua[i];
        try {
            // Berita Xinet: faktanya sudah lengkap dari situs resmi, tidak
            // perlu mengambil isi dari halaman lain (dan tidak boleh --
            // sumbernya sudah benar sejak awal).
            let teks, jumlahParagraf;
            if (a.fakta) {
                teks = a.fakta.join(" ");
                jumlahParagraf = a.fakta.length;
            } else {
                const isi = await isiArtikel.ambilIsiPenuh(a.link);
                if (isi.teks.length < 700) {
                    console.log(`    ⏭  ${String(i + 1).padStart(3)}/${target}  isi cuma ${isi.teks.length} kar, dilewati`);
                    await new Promise((r) => setTimeout(r, 1200));
                    continue;
                }
                teks = isi.teks;
                jumlahParagraf = isi.jumlahParagraf;
            }

            const foto = await lib.cariFoto(lib.kataKunciFoto(a.judul, a.kategori));
            const { baris, sumber } = buatBaris(a, foto, teks);
            if (a.ringkasSiap) baris.excerpt = a.ringkasSiap;
            siap.push({ baris, sumber, foto, jumlahParagraf });
            console.log(`    ✅ ${String(i + 1).padStart(3)}/${target}  ${String(teks.length).padStart(5)} kar · ${String(jumlahParagraf).padStart(2)} par · ${foto ? "foto ✓" : "foto ✗"}  ${a.judul.slice(0, 42)}`);
        } catch (e) {
            console.log(`    ❌ ${String(i + 1).padStart(3)}/${target}  ${e.message.slice(0, 50)}`);
        }
        await new Promise((r) => setTimeout(r, 1200));
    }

    console.log(`\n    berita siap simpan: ${siap.length}`);

    // ── Simpan ke Supabase ──
    const sb = lib.db();

    if (!janganHapus) {
        console.log("\n  ═══ RESET: HAPUS BERITA LAMA ═══");
        const { count: sebelum } = await sb.from("news_articles").select("*", { count: "exact", head: true });
        console.log(`    berita lama: ${sebelum}`);
        // Hapus dengan syarat id > 0 (semua baris) -- Supabase menolak delete tanpa filter
        const { error: hapusErr } = await sb.from("news_articles").delete().gte("id", 0);
        if (hapusErr) { console.log(`    ❌ GAGAL hapus: ${hapusErr.message}`); return; }
        const { count: sesudah } = await sb.from("news_articles").select("*", { count: "exact", head: true });
        console.log(`    ✅ dihapus. sisa: ${sesudah}`);
    }

    console.log("\n  ═══ SIMPAN BERITA BARU ═══");
    let masuk = 0, gagal = 0;
    for (let i = 0; i < siap.length; i += 25) {
        const batch = siap.slice(i, i + 25).map((s) => s.baris);
        const { error } = await sb.from("news_articles").insert(batch);
        if (error) {
            // Coba satu per satu kalau batch gagal (mis. ada slug duplikat)
            for (const b of batch) {
                const { error: e1 } = await sb.from("news_articles").insert(b);
                if (e1) { gagal++; console.log(`      ❌ ${b.title.slice(0, 45)}: ${e1.message.slice(0, 60)}`); }
                else masuk++;
            }
        } else {
            masuk += batch.length;
            console.log(`    ✅ batch ${Math.floor(i / 25) + 1}: ${batch.length} berita`);
        }
    }

    console.log(`\n  ═══ SIMPAN SUMBER (KREDIT) ═══`);
    let kredit = 0;
    for (const s of siap) {
        const { data: artikel } = await sb.from("news_articles").select("id").eq("slug", s.baris.slug).maybeSingle();
        if (!artikel) continue;
        const { error } = await sb.from("news_sources").insert({
            article_id: artikel.id,
            source_name: s.sumber.nama,
            source_url: s.sumber.url,
            source_title: s.sumber.judul,
            source_published_at: s.sumber.waktu ? new Date(s.sumber.waktu).toISOString() : null,
            notes: s.foto ? `Foto: ${s.foto.kredit} (${s.foto.lisensi}) — ${s.foto.halaman}` : null
        });
        if (!error) kredit++;
    }
    console.log(`    ✅ ${kredit} kredit tersimpan`);

    const { count: akhir } = await sb.from("news_articles").select("*", { count: "exact", head: true });
    console.log("\n  ═══ HASIL ═══");
    console.log(`    berita tersimpan : ${masuk}`);
    console.log(`    gagal            : ${gagal}`);
    console.log(`    kredit sumber    : ${kredit}`);
    console.log(`    TOTAL di database: ${akhir}\n`);
})().catch((e) => console.log("\n  ❌ ERROR: " + e.message + "\n"));
