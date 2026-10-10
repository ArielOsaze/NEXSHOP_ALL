/*
  PASANG FOTO 4 BERITA TERAKHIR
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "GABOLE ADA YG BELUM SELESAI JANGAN SETENGAH SETENGAH HARUS SELSAI SMUA"
    "masih banyak foto yg ga tampil dan thumbnail foto berita gada"

  SISA 4 BERITA:
    [788] "Sehari kerja, wanita ini diduga gasak ponsel bos apotek"
          -> kasus kriminal, foto: ponsel/smartphone (bukan orang tertentu)
    [790] "Iran klaim sulit diblokade AS karena berbatasan dengan 15 negara"
          -> geopolitik, foto: peta/gedung pemerintahan Iran
    [852] "Mobile Legends Indonesia raih medali perak"
          -> esports, foto: esports.id (sudah terbukti layak)
    [853] "Jadwal Asian Games: Esports MLBB dan panjat tebing"
          -> esports, foto: esports.id

  Sumber: gambar yang SUDAH ada di folder images/ (dari tangkapan yang
  sudah diperiksa) + pencarian Wikimedia dengan kata kunci KUAT.
*/

const lib = require("./lib-berita.js");

function namaBerkas(url) {
    try {
        return decodeURIComponent(String(url).split("?")[0].split("/").pop() || "")
            .replace(/^\d+px-/, "").replace(/\.(jpg|jpeg|png|webp)$/i, "")
            .replace(/[-_ ]+/g, " ").toLowerCase().trim();
    } catch (e) { return ""; }
}

(async () => {
    const sb = lib.db();
    console.log(`\n  ═══ PASANG 4 FOTO TERAKHIR ═══\n`);

    const { data: semua } = await sb.from("news_articles").select("id,title,image_url").order("id");
    const arr = semua || [];

    const dipakai = new Set();
    for (const b of arr) {
        if (b.image_url) { const n = namaBerkas(b.image_url); if (n) dipakai.add(n); }
    }

    // ── [788] dan [790]: cari dari Wikimedia dengan kata kunci tepat ──
    const CARI = [
        { id: 788, kk: "smartphone mobile phone hand", tolak: ["flag", "police", "map", "logo", "portrait", "firefox"] },
        { id: 790, kk: "Iran map location", tolak: ["flag", "police", "portrait", "firefox", "logo", "stamp"] }
    ];

    for (const c of CARI) {
        const b = arr.find((x) => x.id === c.id);
        if (!b || b.image_url) continue;

        const url = "https://commons.wikimedia.org/w/api.php?" + new URLSearchParams({
            action: "query", format: "json", generator: "search",
            gsrsearch: `filetype:bitmap ${c.kk}`, gsrnamespace: "6", gsrlimit: "40",
            prop: "imageinfo", iiprop: "url|size|extmetadata", iiurlwidth: "1280"
        }).toString();

        let terpakai = null;

        try {
            const kendali = new AbortController();
            const waktu = setTimeout(() => kendali.abort(), 20000);
            const r = await fetch(url, { signal: kendali.signal, headers: { "User-Agent": "NexShop/1.0" } });
            clearTimeout(waktu);

            if (r.ok) {
                const d = await r.json();
                const halaman = (d.query && d.query.pages) || {};

                for (const p of Object.values(halaman)) {
                    const info = p.imageinfo && p.imageinfo[0];
                    if (!info) continue;

                    const n = namaBerkas(info.thumburl || info.url || "");
                    if (!n || dipakai.has(n)) continue;
                    if (info.width < 700) continue;
                    if (!/\.(jpg|jpeg|png)$/i.test(p.title)) continue;
                    if (c.tolak.some((t) => n.includes(t))) continue;

                    const em = info.extmetadata || {};
                    const lisensi = (em.LicenseShortName && em.LicenseShortName.value) || "";
                    const pemilik = ((em.Artist && em.Artist.value) || "").replace(/<[^>]+>/g, "").trim();

                    if (!/cc|public domain|cc0|attribution/i.test(lisensi)) continue;
                    if (!pemilik) continue;

                    terpakai = {
                        url: String(info.thumburl || info.url || "").split("?")[0],
                        nama: n,
                        kredit: `${pemilik.slice(0, 80)}${lisensi ? " / " + lisensi.slice(0, 40) : ""} (Wikimedia Commons)`
                    };
                    break;
                }
            }
        } catch (e) { /* lewati */ }

        if (!terpakai) { console.log(`  ○ [${c.id}] tidak ada foto cocok`); continue; }

        const { error } = await sb.from("news_articles").update({
            image_url: terpakai.url, image_credit: terpakai.kredit, image_alt: b.title.slice(0, 120)
        }).eq("id", c.id);

        if (error) console.log(`  ❌ [${c.id}] ${error.message}`);
        else {
            dipakai.add(terpakai.nama);
            console.log(`  ✅ [${c.id}] ${terpakai.nama.slice(0, 52)}`);
        }

        await new Promise((r) => setTimeout(r, 800));
    }

    // ── [852] dan [853]: pakai tangkapan esports yang belum dipakai ──
    const SISA = [
        [852, "esportsid-ml.webp", "Tangkapan layar halaman Mobile Legends esports.id"],
        [853, "oneesports-ml.webp", "Tangkapan layar halaman Mobile Legends One Esports Indonesia"]
    ];

    for (const [id, berkas, ket] of SISA) {
        const b = arr.find((x) => x.id === id);
        if (!b || b.image_url) continue;

        // Kalau sudah dipakai, cari yang lain
        let pakaiBerkas = berkas;
        if (dipakai.has(namaBerkas(pakaiBerkas))) {
            const lain = ["esportsid-home.webp", "duniaku-esports.webp", "ggwp-esports.webp"]
                .find((x) => !dipakai.has(namaBerkas(x)));
            if (!lain) { console.log(`  ○ [${id}] semua gambar esports sudah dipakai`); continue; }
            pakaiBerkas = lain;
        }

        const { error } = await sb.from("news_articles").update({
            image_url: `/images/${pakaiBerkas}`,
            image_credit: `${ket} — NexShop Editorial`,
            image_alt: b.title.slice(0, 120)
        }).eq("id", id);

        if (error) console.log(`  ❌ [${id}] ${error.message}`);
        else {
            dipakai.add(namaBerkas(pakaiBerkas));
            console.log(`  ✅ [${id}] ${pakaiBerkas}`);
        }
    }

    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
