/*
  PERIKSA SATU PER SATU: FOTO INI NYAMBUNG ATAU TIDAK?
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"

  ALASAN PEMERIKSAAN MANUAL:
    Pemeriksa otomatis melaporkan 21 foto "melenceng" karena nama fotonya
    memuat kata berbahaya ("jalan", "gandeng", "museum", "lobi", ...).
    TAPI sebagian itu POSITIF PALSU:

      [469] "KP2MI GANDENG Unpad Siapkan Pekerja Migran"
            foto: "museum ne`gandeng toraja"
            -> "gandeng" di judul = MENGGANDENG (bekerja sama)
            -> "gandeng" di foto  = nama tempat (Museum Ne' Gandeng)
            -> ARTI BEDA = MELENceng ❌

      [364] "Apple GANDENG LG Bikin Produk Smart Home"
            foto: "museum ne`gandeng toraja"
            -> sama, MELENceng ❌

    Untuk memutuskan dengan benar, perlu dilihat:
      - judul LENGKAP berita
      - nama berkas foto LENGKAP
      - kata mana yang membuat cocok

  Skrip ini HANYA MEMERIKSA (tidak mengubah apa pun), supaya keputusan
  bisa diambil dengan melihat data sungguhan.
*/

const lib = require("./lib-berita.js");

const BAHAYA = ["lobi", "jalan", "bank", "kunci", "meja", "kursi", "pohon",
    "buku", "kepala", "rumah", "gambar", "peta", "potter", "waiting room",
    "museum", "gandeng", "tanah", "perusahaan", "pekerjaan", "textile", "air"];

function namaBerkas(url) {
    try {
        return decodeURIComponent(String(url).split("?")[0].split("/").pop() || "")
            .replace(/^\d+px-/, "").replace(/\.(jpg|jpeg|png|webp)$/i, "")
            .replace(/[-_ ]+/g, " ").toLowerCase().trim();
    } catch (e) { return ""; }
}

(async () => {
    const sb = lib.db();

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,image_url,image_credit")
        .order("id");

    const ID_PERIKSA = [115, 181, 321, 330, 335, 364, 421, 469, 481];

    console.log(`\n  ═══════════════════════════════════════════════════════════`);
    console.log(`  ═══  FOTO YANG PERLU DIPUTUSKAN: NYAMBUNG ATAU MELENceng  ═══`);
    console.log(`  ═══════════════════════════════════════════════════════════\n`);

    for (const id of ID_PERIKSA) {
        const b = (semua || []).find((x) => x.id === id);
        if (!b) continue;

        console.log(`  ─────────────────────────────────────────────────────────`);
        console.log(`  [${id}] ${b.title}`);
        console.log(`  ─────────────────────────────────────────────────────────`);

        // Foto utama
        if (b.image_url) {
            const n = namaBerkas(b.image_url);
            const kena = BAHAYA.filter((k) => n.includes(k));
            console.log(`    UTAMA   : ${n.slice(0, 62)}`);
            if (kena.length) console.log(`              ⚠️  kata: ${kena.join(", ")}`);
        }

        // Foto sisipan
        const figs = [...String(b.content || "").matchAll(/<figure[^>]*>[\s\S]*?<\/figure>/g)].map((m) => m[0]);
        figs.forEach((f, i) => {
            const src = (f.match(/<img[^>]+src="([^"]+)"/) || [])[1] || "";
            const cap = (f.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/) || [])[1] || "";
            const n = namaBerkas(src);
            const kena = BAHAYA.filter((k) => n.includes(k));
            console.log(`    sisipan${i + 1}: ${n.slice(0, 62)}`);
            if (kena.length) console.log(`              ⚠️  kata: ${kena.join(", ")}`);
            if (cap) console.log(`              kredit: ${cap.replace(/<[^>]+>/g, "").trim().slice(0, 60)}`);
        });

        // Kalimat yang memuat kata berbahaya di judul (untuk menilai arti)
        const judulKecil = b.title.toLowerCase();
        const kenaJudul = BAHAYA.filter((k) => judulKecil.includes(k));
        if (kenaJudul.length) {
            console.log(`    kata di JUDUL: ${kenaJudul.join(", ")}`);
            for (const k of kenaJudul) {
                const pos = judulKecil.indexOf(k);
                console.log(`      "...${b.title.slice(Math.max(0, pos - 22), pos + k.length + 22)}..."`);
            }
        }
        console.log("");
    }

    console.log(`  ═══ SELESAI — tidak ada yang diubah ═══\n`);
})().catch((e) => console.log("  ❌ " + e.message));
