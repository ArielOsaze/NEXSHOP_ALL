/*
  PASANG TANGKAPAN SITUS ESPORTS KE BERITA MPL ID
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "masih banyak foto yg ga tampil dan thumbnail foto berita gada"
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"
    "banyttakin mpl id"

  TANGKAPAN YANG SUDAH DIPERIKSA (layak dipakai):
    esportsid-ml.webp      -> halaman Mobile Legends esports.id
                              (menampilkan MPL ID S18 + foto tim di panggung)
    esportsid-home.webp    -> portal esports.id
    oneesports-ml.webp     -> halaman Mobile Legends One Esports Indonesia
    duniaku-esports.webp   -> halaman esports Duniaku
    ggwp-esports.webp      -> halaman esports GGWP

  Pemasangan: satu gambar satu berita (tidak boleh kembar).
*/

const lib = require("./lib-berita.js");

const LOKAL = [
    [846, "esportsid-ml.webp", "Tangkapan layar halaman Mobile Legends esports.id"],
    [847, "oneesports-ml.webp", "Tangkapan layar halaman Mobile Legends One Esports Indonesia"],
    [849, "esportsid-home.webp", "Tangkapan layar portal esports.id"],
    [850, "duniaku-esports.webp", "Tangkapan layar halaman esports Duniaku"],
    [851, "ggwp-esports.webp", "Tangkapan layar halaman esports GGWP"]
];

function namaBerkas(url) {
    try {
        return decodeURIComponent(String(url).split("?")[0].split("/").pop() || "")
            .replace(/^\d+px-/, "").replace(/\.(jpg|jpeg|png|webp)$/i, "")
            .replace(/[-_ ]+/g, " ").toLowerCase().trim();
    } catch (e) { return ""; }
}

(async () => {
    const sb = lib.db();
    console.log(`\n  ═══ PASANG TANGKAPAN ESPORTS ═══\n`);

    const { data: semua } = await sb.from("news_articles").select("id,title,image_url").order("id");
    const arr = semua || [];

    const dipakai = new Set();
    for (const b of arr) {
        if (b.image_url) { const n = namaBerkas(b.image_url); if (n) dipakai.add(n); }
    }

    let terpasang = 0;

    for (const [id, berkas, ket] of LOKAL) {
        const b = arr.find((x) => x.id === id);
        if (!b) { console.log(`  ⚠️  [${id}] tidak ada`); continue; }
        if (b.image_url) { console.log(`  ○ [${id}] sudah punya foto`); continue; }
        if (dipakai.has(namaBerkas(berkas))) { console.log(`  ○ [${id}] ${berkas} sudah dipakai`); continue; }

        const { error } = await sb.from("news_articles").update({
            image_url: `/images/${berkas}`,
            image_credit: `${ket} — NexShop Editorial`,
            image_alt: b.title.slice(0, 120)
        }).eq("id", id);

        if (error) console.log(`  ❌ [${id}] ${error.message}`);
        else {
            terpasang++;
            dipakai.add(namaBerkas(berkas));
            console.log(`  ✅ [${id}] ${berkas.padEnd(24)} ${b.title.slice(0, 42)}`);
        }
    }

    console.log(`\n  foto terpasang: ${terpasang}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
