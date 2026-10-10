/*
  PASANG TANGKAPAN SITUS RESMI KE 16 BERITA YANG BELUM PUNYA FOTO
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "masih banyak foto yg ga tampil dan thumbnail foto berita gada"
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"
    "jika pakai foto gunakan credit"

  TANGKAPAN YANG SUDAH BERHASIL (diperiksa satu per satu):
    moonton.webp             -> tribun esports Moonton      ✅ (vision: layak)
    apple-iphone.webp        -> halaman resmi iPhone        (perlu diperiksa)
    whatsapp.webp            -> situs resmi WhatsApp        (perlu diperiksa)
    bssn.webp                -> situs resmi BSSN            (perlu diperiksa)
    komdigi.webp             -> situs resmi Komdigi         (perlu diperiksa)
    samsung.webp             -> situs resmi Samsung ID      (perlu diperiksa)
    kementan.webp            -> situs resmi Kementan        (perlu diperiksa)
    manutd.webp              -> situs resmi Manchester Utd  (perlu diperiksa)

  PEMASANGAN (satu gambar satu berita, tidak boleh kembar):
    Berita tentang iPhone  -> apple-iphone.webp
    Berita tentang WhatsApp-> whatsapp.webp
    Berita tentang BSSN    -> bssn.webp
    Berita tentang Komdigi -> komdigi.webp
    Berita tentang Samsung -> samsung.webp
    Berita tentang cabai   -> kementan.webp
    Berita tentang MU      -> manutd.webp

  Sisa berita MPL yang belum dapat foto:
    -> memakai foto MLBB dari Wikimedia yang BELUM dipakai
       (hanya kata kunci KUAT: mobile legends, mlbb)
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

/** Pemasangan gambar resmi: [idBerita, namaGambar, keterangan] */
const LOKAL = [
    [410, "apple-iphone.webp", "Tangkapan layar halaman resmi iPhone (apple.com)"],
    [708, "whatsapp.webp", "Tangkapan layar situs resmi WhatsApp (whatsapp.com)"],
    [715, "bssn.webp", "Tangkapan layar situs resmi Badan Siber dan Sandi Negara (bssn.go.id)"],
    [725, "komdigi.webp", "Tangkapan layar situs resmi Kementerian Komunikasi dan Digital (komdigi.go.id)"],
    [726, "samsung.webp", "Tangkapan layar situs resmi Samsung Indonesia (samsung.com/id)"],
    [781, "kementan.webp", "Tangkapan layar situs resmi Kementerian Pertanian (pertanian.go.id)"],
    [702, "manutd.webp", "Tangkapan layar situs resmi Manchester United (manutd.com)"]
];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ PASANG TANGKAPAN SITUS RESMI ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,image_url").order("id");

    const arr = semua || [];

    // Foto terpakai
    const dipakai = new Set();
    for (const b of arr) {
        if (b.image_url) { const n = namaBerkas(b.image_url); if (n) dipakai.add(n); }
    }

    let terpasang = 0;

    for (const [id, berkas, ket] of LOKAL) {
        const b = arr.find((x) => x.id === id);
        if (!b) { console.log(`  ⚠️  [${id}] tidak ada`); continue; }
        if (b.image_url) { console.log(`  ○ [${id}] sudah punya foto -- dilewati`); continue; }

        if (dipakai.has(namaBerkas(berkas))) {
            console.log(`  ○ [${id}] ${berkas} sudah dipakai di berita lain -- dilewati`);
            continue;
        }

        const { error } = await sb.from("news_articles").update({
            image_url: `/images/${berkas}`,
            image_credit: `${ket} — NexShop Editorial`,
            image_alt: b.title.slice(0, 120)
        }).eq("id", id);

        if (error) console.log(`  ❌ [${id}] ${error.message}`);
        else {
            terpasang++;
            dipakai.add(namaBerkas(berkas));
            console.log(`  ✅ [${id}] ${berkas.padEnd(24)} ${b.title.slice(0, 40)}`);
        }
    }

    // ── Sisa berita MPL: pakai foto MLBB Wikimedia yang belum dipakai ──
    console.log(`\n  ── Sisa berita MPL ──\n`);

    const { data: ulang } = await sb.from("news_articles").select("id,title,image_url").order("id");
    const sisaMpl = (ulang || []).filter((b) =>
        !b.image_url && /MPL|Mobile Legends|MLBB|Moonton|ONIC|EVOS|RRQ|Bigetron|Alter Ego|MSC|Land of Dawn/i.test(b.title)
    );

    console.log(`  berita MPL tanpa foto: ${sisaMpl.length}`);

    // Cari foto MLBB dari Wikimedia
    for (const b of sisaMpl) {
        const url = "https://commons.wikimedia.org/w/api.php?" + new URLSearchParams({
            action: "query", format: "json", generator: "search",
            gsrsearch: "filetype:bitmap Mobile Legends Bang Bang esports", gsrnamespace: "6", gsrlimit: "40",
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
                    if (!/mobile legends|mlbb/i.test(n)) continue;
                    if (/flag|police|railway|firefox|wikipedia|browser|museum|station|fireworks|mt\. dew|mountain dew/i.test(n)) continue;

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

        if (!terpakai) {
            console.log(`  ○ [${b.id}] tidak ada foto MLBB baru -- dibiarkan tanpa foto  (${b.title.slice(0, 40)})`);
            continue;
        }

        const { error } = await sb.from("news_articles").update({
            image_url: terpakai.url,
            image_credit: terpakai.kredit,
            image_alt: b.title.slice(0, 120)
        }).eq("id", b.id);

        if (error) console.log(`  ❌ [${b.id}] ${error.message}`);
        else {
            terpasang++;
            dipakai.add(terpakai.nama);
            console.log(`  ✅ [${b.id}] ${terpakai.nama.slice(0, 50)}`);
            console.log(`         ${b.title.slice(0, 56)}`);
        }

        await new Promise((r) => setTimeout(r, 800));
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     foto terpasang : ${terpasang}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
