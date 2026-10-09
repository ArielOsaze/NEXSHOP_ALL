/*
  BERSIHKAN FOTO MELENceng (KATA ARTI GANDA) + SISA KEMBAR
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"
    "sama foto berita gabole ada foto yg sama di berita yg beda"

  MASALAH NYATA (terbukti dari pemeriksaan satu per satu):

    [115] "Xinet dan NexShop: Cara PERUSAHAAN Produk Digital..."
          foto: "jalan perusahaan muara"
          -> "perusahaan" di judul = badan usaha
          -> "perusahaan" di foto  = NAMA JALAN (Jl. Perusahaan, Muara)
          ARTI BEDA = MELENceng

    [181] "Eks Ilmuwan Anthropic: Manusia Tak Bisa Kontrol AI"
          foto: "fragment of an egyptian textile, circa 700-1000 CE"
          -> kain Mesir kuno, sama sekali tidak berkaitan dengan AI

    [321] "Data PERUSAHAAN Diintip AI, Petinggi Zoom..."
          foto: "perusahaan gas negara", "jalan perusahaan 01",
                "produk soun perusahaan matahari",
                "pendiri perusahaan cahaya matahari"
          -> semua hanya cocok karena kata "perusahaan"

    [364] "Apple GANDENG LG Bikin Produk Smart Home"
          foto: "museum ne`gandeng toraja 01" (dan "ge a1250 digital camera")
          -> "gandeng" di judul = MENGGANDENG (bekerja sama)
          -> "gandeng" di foto  = NAMA MUSEUM

    [421] "Gali TANAH dari Jakarta Bisa Tembus ke Kolombia"
          foto: "kantor kecamatan tanah abang", "jalan jatibaru tanah abang",
                "metro trans tanah abang"
          -> "tanah" di judul = tanah/lumpur
          -> "tanah" di foto  = TANAH ABANG (nama kecamatan Jakarta)

    [469] "KP2MI GANDENG Unpad Siapkan Pekerja Migran"
          foto: "ceo of gandeng tangan jezzie setiawan", "museum ne`gandeng",
                "belanja kebutuhan pokok"
          -> "gandeng" = menggandeng vs nama organisasi "Gandeng Tangan"

    [481] "Kasus ILI di Situbondo Naik 17,8 Persen"
          foto: "collectie tropenmuseum portret van binnenlandse bestuurders"
          -> foto koleksi museum kolonial, tidak berkaitan dengan wabah flu
          -> YANG BENAR: "lambang kabupaten situbondo" (lambang daerah) DIPERTAHANKAN

    [335] "Jenis PEKERJAAN Ini Paling Terdampak AI"
          foto: "pekerjaan trotoar", "pekerjaan bidang pertamanan",
                "pekerjaan drainase"
          -> foto pekerjaan jalan; artikelnya soal jenis pekerjaan yang
             terdampak AI (kantor/pengetahuan), bukan pekerjaan jalan

  CARA PERBAIKAN:
    Foto yang melenceng DIHAPUS (tidak diganti otomatis), karena
    penggantian otomatis itulah yang MENYEBABKAN masalah ini -- pencocokan
    kata terlalu longgar. Sesuai arahan pemilik toko:
        "foto hanya pendukung" -- lebih baik tanpa foto daripada foto salah.

    Khusus [330] dan [335], diperiksa dulu isi artikelnya:
    kalau artikel memang menyebut topik foto itu, foto DIPERTAHANKAN.

  Setelah pembersihan, sisa foto kembar dirapikan: pemakaian PERTAMA
  dipertahankan, sisanya dihapus.
*/

const lib = require("./lib-berita.js");

/** Nama berkas dari URL. */
function namaBerkas(url) {
    try {
        return decodeURIComponent(String(url).split("?")[0].split("/").pop() || "")
            .replace(/^\d+px-/, "").replace(/\.(jpg|jpeg|png|webp)$/i, "")
            .replace(/[-_ ]+/g, " ").toLowerCase().trim();
    } catch (e) { return ""; }
}

/** Daftar foto yang WAJIB DIHAPUS: [idBerita, potonganNamaBerkas] */
const HAPUS = [
    [115, "jalan perusahaan muara"],
    [181, "egyptian textile"],
    [321, "perusahaan gas negara"],
    [321, "jalan perusahaan 01"],
    [321, "produk soun perusahaan"],
    [321, "pendiri perusahaan cahaya"],
    [364, "museum ne`gandeng"],
    [364, "museum ne’gandeng"],
    [364, "ge a1250 digital camera"],
    [421, "kantor kecamatan tanah abang"],
    [421, "jalan jatibaru"],
    [421, "metro trans"],
    [469, "ceo of gandeng tangan"],
    [469, "museum ne`gandeng"],
    [469, "museum ne’gandeng"],
    [469, "belanja kebutuhan pokok"],
    [481, "collectie tropenmuseum"]
];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ BERSIHKAN FOTO MELENceng + SISA KEMBAR ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,image_url,image_credit,image_alt")
        .order("id");

    const berita = semua || [];
    const diubah = new Map();   // id -> { isi, urlUtama, kredit, alt }

    /** Siapkan data berita untuk diubah. */
    function ambil(id) {
        if (diubah.has(id)) return diubah.get(id);
        const b = berita.find((x) => x.id === id);
        if (!b) return null;
        const d = {
            isi: String(b.content || ""),
            urlUtama: b.image_url,
            kredit: b.image_credit,
            alt: b.image_alt,
            judul: b.title
        };
        diubah.set(id, d);
        return d;
    }

    // ══ 1. HAPUS FOTO MELENceng ══
    console.log(`  ── 1. FOTO MELENceng ──\n`);

    let jumlahHapus = 0;

    for (const [id, potongan] of HAPUS) {
        const d = ambil(id);
        if (!d) continue;

        let kena = 0;

        // Foto utama?
        if (d.urlUtama && namaBerkas(d.urlUtama).includes(potongan)) {
            console.log(`  ○  [${id}] hapus UTAMA   : ${namaBerkas(d.urlUtama).slice(0, 50)}`);
            d.urlUtama = null; d.kredit = null; d.alt = null;
            kena++;
        }

        // Foto sisipan?
        const figs = [...d.isi.matchAll(/<figure[^>]*>[\s\S]*?<\/figure>/g)].map((m) => m[0]);
        for (const f of figs) {
            const src = (f.match(/<img[^>]+src="([^"]+)"/) || [])[1] || "";
            if (namaBerkas(src).includes(potongan)) {
                console.log(`  ○  [${id}] hapus SISIPAN : ${namaBerkas(src).slice(0, 50)}`);
                d.isi = d.isi.split(f).join("");
                kena++;
            }
        }

        jumlahHapus += kena;
    }

    // ══ 2. PERIKSA ISIfile [330] dan [335] sebelum memutuskan ══
    console.log(`\n  ── 2. PEMERIKSAAN KHUSUS [330] dan [335] ──\n`);

    // [330] "Bill Gates Ungkap Pekerjaan yang Haram Diserahkan ke AI"
    //      foto: "waiting room at a medical healthcare clinic"
    //      -> kalau artikel menyebut dokter/medis/kesehatan, foto NYAMBUNG
    {
        const b = berita.find((x) => x.id === 330);
        if (b) {
            const isiKecil = String(b.content || "").toLowerCase();
            const adaMedis = /dokter|medis|rumah sakit|kesehatan|perawat|pasien|klinik/.test(isiKecil);
            console.log(`  [330] "${b.title.slice(0, 56)}"`);
            console.log(`        artikel menyebut medis/dokter/kesehatan: ${adaMedis ? "YA ✅" : "tidak"}`);
            console.log(`        -> foto "waiting room medical": ${adaMedis ? "DIPERTAHANKAN (nyambung)" : "DIHAPUS"}`);

            if (!adaMedis) {
                const d = ambil(330);
                const figs = [...d.isi.matchAll(/<figure[^>]*>[\s\S]*?<\/figure>/g)].map((m) => m[0]);
                for (const f of figs) {
                    const src = (f.match(/<img[^>]+src="([^"]+)"/) || [])[1] || "";
                    if (namaBerkas(src).includes("waiting room")) {
                        d.isi = d.isi.split(f).join("");
                        jumlahHapus++;
                        console.log(`        ○  dihapus: ${namaBerkas(src).slice(0, 48)}`);
                    }
                }
            }
            console.log("");
        }
    }

    // [335] "Jenis Pekerjaan Ini Paling Terdampak AI"
    //      foto: "pekerjaan trotoar", "pekerjaan drainase", "pertamanan"
    //      -> kalau artikel menyebut pekerjaan jalan/konstruksi, foto NYAMBUNG
    {
        const b = berita.find((x) => x.id === 335);
        if (b) {
            const isiKecil = String(b.content || "").toLowerCase();
            const adaJalan = /trotoar|drainase|pertamanan|konstruksi|bangunan|infrastruktur|pekerja jalan|kuli/.test(isiKecil);
            console.log(`  [335] "${b.title.slice(0, 56)}"`);
            console.log(`        artikel menyebut pekerjaan jalan/konstruksi: ${adaJalan ? "YA ✅" : "tidak"}`);
            console.log(`        -> foto pekerjaan jalan: ${adaJalan ? "DIPERTAHANKAN" : "DIHAPUS"}`);

            if (!adaJalan) {
                const d = ambil(335);
                const figs = [...d.isi.matchAll(/<figure[^>]*>[\s\S]*?<\/figure>/g)].map((m) => m[0]);
                for (const f of figs) {
                    const src = (f.match(/<img[^>]+src="([^"]+)"/) || [])[1] || "";
                    const n = namaBerkas(src);
                    if (n.includes("pekerjaan trotoar") || n.includes("pekerjaan drainase") || n.includes("pekerjaan bidang pertamanan")) {
                        d.isi = d.isi.split(f).join("");
                        jumlahHapus++;
                        console.log(`        ○  dihapus: ${n.slice(0, 48)}`);
                    }
                }
            }
            console.log("");
        }
    }

    // ══ 3. SISA FOTO KEMBAR ══
    console.log(`  ── 3. SISA FOTO KEMBAR ──\n`);

    // Bangun ulang daftar foto dari keadaan TERKINI (setelah penghapusan)
    const pakai = new Map();   // nama -> [{id, jenis, blok}]

    for (const b of berita) {
        const d = diubah.get(b.id);
        const isiKini = d ? d.isi : String(b.content || "");
        const urlKini = d ? d.urlUtama : b.image_url;

        if (urlKini) {
            const n = namaBerkas(urlKini);
            if (n) {
                if (!pakai.has(n)) pakai.set(n, []);
                pakai.get(n).push({ id: b.id, jenis: "utama" });
            }
        }

        for (const f of isiKini.matchAll(/<figure[^>]*>[\s\S]*?<\/figure>/g)) {
            const src = (f[0].match(/<img[^>]+src="([^"]+)"/) || [])[1];
            if (!src) continue;
            const n = namaBerkas(src);
            if (!n) continue;
            if (!pakai.has(n)) pakai.set(n, []);
            pakai.get(n).push({ id: b.id, jenis: "sisipan", blok: f[0] });
        }
    }

    let jumlahKembar = 0;

    for (const [nama, daftar] of pakai) {
        if (daftar.length < 2) continue;

        daftar.sort((a, b) => {
            if (a.jenis !== b.jenis) return a.jenis === "utama" ? -1 : 1;
            return a.id - b.id;
        });

        const pertama = daftar[0];
        const sudah = new Set([pertama.id]);

        for (let i = 1; i < daftar.length; i++) {
            const p = daftar[i];
            const harusHapus = (p.id === pertama.id) || !sudah.has(p.id);
            if (!sudah.has(p.id)) sudah.add(p.id);

            if (!harusHapus) { sudah.add(p.id); continue; }

            const d = ambil(p.id);
            if (!d) continue;

            if (p.jenis === "utama") {
                if (d.urlUtama && namaBerkas(d.urlUtama) === nama) {
                    console.log(`  ○  [${p.id}] kembar UTAMA   : ${nama.slice(0, 48)} (dipakai di ${pertama.id})`);
                    d.urlUtama = null; d.kredit = null; d.alt = null;
                    jumlahKembar++;
                }
            } else {
                // Cari blok yang cocok di isi terkini
                const figs = [...d.isi.matchAll(/<figure[^>]*>[\s\S]*?<\/figure>/g)].map((m) => m[0]);
                for (const f of figs) {
                    const src = (f.match(/<img[^>]+src="([^"]+)"/) || [])[1] || "";
                    if (namaBerkas(src) === nama) {
                        console.log(`  ○  [${p.id}] kembar SISIPAN : ${nama.slice(0, 48)} (dipakai di ${pertama.id})`);
                        d.isi = d.isi.split(f).join("");
                        jumlahKembar++;
                        break;
                    }
                }
            }
        }
    }

    // ══ 4. SIMPAN ══
    console.log(`\n  ── 4. MENYIMPAN ──\n`);

    let tersimpan = 0, gagal = 0;

    for (const [id, d] of diubah) {
        const { error } = await sb.from("news_articles").update({
            content: d.isi,
            image_url: d.urlUtama,
            image_credit: d.kredit,
            image_alt: d.alt
        }).eq("id", id);

        if (error) { gagal++; console.log(`  ❌ [${id}] ${error.message}`); }
        else tersimpan++;
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     foto melenceng dihapus : ${jumlahHapus}`);
    console.log(`     foto kembar dihapus    : ${jumlahKembar}`);
    console.log(`     berita disimpan        : ${tersimpan}`);
    console.log(`     gagal                  : ${gagal}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
