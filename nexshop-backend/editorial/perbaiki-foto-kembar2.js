/*
  PERBAIKI FOTO KEMBAR DI SELURUH PORTAL BERITA
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "sama foto berita gabole ada foto yg sama di berita yg beda"

  TEMUAN (dari pemeriksaan seluruh foto: utama + sisipan):
      total berita     : 307
      foto sisipan     : 464
      nama berkas unik : 438
      FOTO KEMBAR      : 22  ❌

  CONTOH:
      "secretary of state peter kyle visits anthropic"
          dipakai di berita 181 (utama) dan 713 (sisipan)
      "samsung galaxy s25 ultra smartphone bottom view"
          dipakai di berita 317, 394, dan 698
      "apple iphone 5c (14865201840)"
          dipakai di berita 327, 450, dan 730

  DUA JENIS KEMBAR:
    (a) foto sama dipakai di DUA BERITA BERBEDA      -> wajib diganti
    (b) foto sama dipakai 2x di BERITA YANG SAMA     -> juga wajib
        (gambar sama muncul dua kali di satu halaman = jelek)

  CARA PERBAIKAN:
    1. Pemakaian PERTAMA (utama dulu, lalu id terkecil) DIPERTAHANKAN.
    2. Yang belakangan: cari pengganti yang nyambung lewat lib-foto-nyambung
       (fungsi cariFoto mengembalikan DAFTAR kandidat; yang dipakai yang
        belum pernah dipakai di berita mana pun).
    3. Tidak ada pengganti nyambung -> foto DIHAPUS.
       (sesuai arahan: foto hanya pendukung; foto melenceng lebih buruk
        daripada tanpa foto)

  Catatan penting: fungsi aslinya bernama `cariFoto(judul, isi, opsi)` dan
  mengembalikan array. Versi pertama skrip ini salah memanggil
  `cariFotoNyambung` yang tidak ada -- sudah diperbaiki.
*/

const lib = require("./lib-berita.js");
const foto = require("./lib-foto-nyambung.js");

/** Nama berkas dari URL (kunci pembanding kembar). */
function namaBerkas(url) {
    try {
        return decodeURIComponent(String(url).split("?")[0].split("/").pop() || "")
            .replace(/^\d+px-/, "")
            .replace(/\.(jpg|jpeg|png|webp)$/i, "")
            .replace(/[-_ ]+/g, " ")
            .toLowerCase().trim();
    } catch (e) { return ""; }
}

/** Daftar foto di satu berita: utama + sisipan. */
function fotoBerita(b) {
    const daftar = [];
    if (b.image_url) daftar.push({ jenis: "utama", url: b.image_url });

    const figs = [...String(b.content || "").matchAll(/<figure[^>]*>[\s\S]*?<\/figure>/g)].map((m) => m[0]);
    for (const f of figs) {
        const src = (f.match(/<img[^>]+src="([^"]+)"/) || [])[1];
        if (src) daftar.push({ jenis: "sisipan", url: src, blok: f });
    }
    return daftar;
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ PERBAIKI FOTO KEMBAR ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,image_url,image_credit,image_alt")
        .order("id");

    const berita = semua || [];

    // ── Peta: nama berkas -> daftar pemakaian ──
    const peta = new Map();
    for (const b of berita) {
        for (const f of fotoBerita(b)) {
            const n = namaBerkas(f.url);
            if (!n) continue;
            if (!peta.has(n)) peta.set(n, []);
            peta.get(n).push({ id: b.id, jenis: f.jenis, blok: f.blok });
        }
    }

    // ── Tentukan yang harus diperbaiki ──
    const harus = [];   // { id, jenis, blok, nama }

    for (const [nama, pakai] of peta) {
        if (pakai.length < 2) continue;

        pakai.sort((a, b) => {
            if (a.jenis !== b.jenis) return a.jenis === "utama" ? -1 : 1;
            return a.id - b.id;
        });

        // Pemakaian pertama dipertahankan
        const pertama = pakai[0];
        const sudahAdaDiBerita = new Set([pertama.id]);

        for (let i = 1; i < pakai.length; i++) {
            const p = pakai[i];
            if (p.id === pertama.id) {
                // Berita yang sama -> gambar sama muncul 2x, harus diperbaiki
                harus.push({ ...p, nama });
            } else if (!sudahAdaDiBerita.has(p.id)) {
                sudahAdaDiBerita.add(p.id);
                harus.push({ ...p, nama });
            } else {
                harus.push({ ...p, nama });
            }
        }
    }

    console.log(`  foto kembar yang harus diperbaiki: ${harus.length}\n`);

    if (harus.length === 0) {
        console.log(`  ✅ TIDAK ADA foto kembar\n`);
        return;
    }

    // ── Kelompokkan per berita (isi disimpan sekali saja) ──
    const perBerita = new Map();
    for (const h of harus) {
        if (!perBerita.has(h.id)) perBerita.set(h.id, []);
        perBerita.get(h.id).push(h);
    }

    const dipakaiGlobal = new Set(peta.keys());
    let diganti = 0, dihapus = 0, gagal = 0;

    /** Cari satu foto pengganti yang nyambung & belum dipakai. */
    async function cariPengganti(judul, isi) {
        const kandidat = await foto.cariFoto(judul, isi, { maks: 8, minSkor: 2 }).catch(() => []);
        for (const k of kandidat || []) {
            const n = namaBerkas(k.url);
            if (n && !dipakaiGlobal.has(n)) return k;
        }
        return null;
    }

    for (const [id, daftar] of perBerita) {
        const b = berita.find((x) => x.id === id);
        if (!b) continue;

        let isi = String(b.content || "");
        let urlUtama = b.image_url;
        let kreditUtama = b.image_credit;
        let altUtama = b.image_alt;
        let berubah = false;

        for (const h of daftar) {
            if (h.jenis === "utama") {
                const hasil = await cariPengganti(b.title, isi.slice(0, 600));
                if (hasil) {
                    urlUtama = hasil.url;
                    kreditUtama = `${hasil.kredit || "NexShop Editorial"}${hasil.lisensi ? " / " + hasil.lisensi : ""}`;
                    altUtama = b.title.slice(0, 120);
                    dipakaiGlobal.add(namaBerkas(hasil.url));
                    diganti++;
                    console.log(`  ✅ [${id}] foto utama  -> ${namaBerkas(hasil.url).slice(0, 46)}`);
                } else {
                    urlUtama = null; kreditUtama = null; altUtama = null;
                    dihapus++;
                    console.log(`  ○  [${id}] foto utama DIHAPUS (tidak ada pengganti nyambung)`);
                }
                berubah = true;

            } else {
                const hasil = await cariPengganti(b.title, isi.slice(0, 600));
                if (hasil) {
                    const blokBaru = h.blok
                        .replace(/(<img[^>]+src=")[^"]+(")/, `$1${hasil.url}$2`)
                        .replace(/<figcaption[^>]*>[\s\S]*?<\/figcaption>/,
                            `<figcaption>Foto: ${hasil.kredit || "NexShop Editorial"}${hasil.lisensi ? " / " + hasil.lisensi : ""}</figcaption>`);
                    isi = isi.split(h.blok).join(blokBaru);
                    dipakaiGlobal.add(namaBerkas(hasil.url));
                    diganti++;
                    console.log(`  ✅ [${id}] sisipan    -> ${namaBerkas(hasil.url).slice(0, 46)}`);
                } else {
                    isi = isi.split(h.blok).join("");
                    dihapus++;
                    console.log(`  ○  [${id}] sisipan DIHAPUS (tidak ada pengganti nyambung)`);
                }
                berubah = true;
            }
        }

        if (berubah) {
            const { error } = await sb.from("news_articles").update({
                content: isi,
                image_url: urlUtama,
                image_credit: kreditUtama,
                image_alt: altUtama
            }).eq("id", id);

            if (error) { gagal++; console.log(`  ❌ [${id}] gagal simpan: ${error.message}`); }
        }
    }

    console.log(`\n  ═══ HASIL SEMENTARA ═══`);
    console.log(`     foto diganti : ${diganti}`);
    console.log(`     foto dihapus : ${dihapus}`);
    console.log(`     gagal simpan : ${gagal}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
