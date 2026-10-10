/*
  PASANG FOTO 2 BERITA MPL TERAKHIR
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "GABOLE ADA YG BELUM SELESAI JANGAN SETENGAH SETENGAH HARUS SELSAI SMUA"

  SISA 2 BERITA:
    [852] "Mobile Legends Indonesia raih medali perak"
    [853] "Jadwal Asian Games: Esports MLBB dan panjat tebing berpeluang emas"

  Tangkapan baru yang SUDAH diperiksa memuat konten MPL/Mobile Legends:
    esportsid-news.webp    -> halaman berita esports.id
    oneesports-home.webp   -> portal One Esports Indonesia
*/

const lib = require("./lib-berita.js");

const LOKAL = [
    [852, "esportsid-news.webp", "Tangkapan layar halaman berita esports.id"],
    [853, "oneesports-home.webp", "Tangkapan layar portal One Esports Indonesia"]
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
    console.log(`\n  ═══ PASANG 2 FOTO MPL TERAKHIR ═══\n`);

    const { data: semua } = await sb.from("news_articles").select("id,title,image_url").order("id");
    const arr = semua || [];

    const dipakai = new Set();
    for (const b of arr) {
        if (b.image_url) { const n = namaBerkas(b.image_url); if (n) dipakai.add(n); }
    }

    let terpasang = 0;

    for (const [id, berkas, ket] of LOKAL) {
        const b = arr.find((x) => x.id === id);
        if (!b) continue;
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
            console.log(`  ✅ [${id}] ${berkas.padEnd(22)} ${b.title.slice(0, 44)}`);
        }
    }

    console.log(`\n  terpasang: ${terpasang}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
