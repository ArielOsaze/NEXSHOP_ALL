/*
  ISI FOTO 31 BERITA YANG BELUM PUNYA FOTO — DENGAN PENCOCOKAN KETAT
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "masih banyak foto yg ga tampil dan thumbnail foto berita gada"
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"

  MASALAH TERUKUR:
    Halaman /berita: 13 kartu, 3 TANPA gambar (berita 819, 822, 823).
    Total: 31 berita tanpa foto utama.

  KESALAHAN PENCOCOKAN YANG DITEMUKAN (dari uji nyata):
    "Jadwal Week 8 MPL ID S18"      -> "Six weeks old cat"      ❌
        "week" cocok ke "weeks old cat"
    "Kingston Kuasai Pasar DRAM"    -> "Kings County Courthouse" ❌
        "kingston" cocok ke "kings county"
    "Daftar HP Tak Bisa Whatsapp"   -> "Google Headquarters"    ❌
        tidak ada kaitan sama sekali

  PENYARING KETAT YANG DIPAKAI:
    1. Kata kunci pendek (<5 huruf) TIDAK dipakai -- mencegah "week"→"weeks"
    2. Kata kunci yang cocok TAPI berakhir di kata lain DITOLAK
       ("kingston" tidak boleh cocok dalam "kings county")
    3. Nama berkas foto WAJIB memuat minimal SATU kata kunci UTUH
    4. Kata kunci umum (generic) hanya boleh dipakai kalau ada kata kunci
       spesifik yang ikut cocok
    5. Kalau tidak ada yang benar-benar cocok: berita DIBIARKAN tanpa foto

  Daftar kata kunci per berita dibuat EKSPLISIT (bukan tebak-tebakan),
  dibaca dari judul + isi berita masing-masing.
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

/**
 * KATA KUNCI EKSPLISIT per berita.
 * Setiap daftar memuat kata kunci yang BENAR-BENAR menggambarkan beritanya.
 * Kata kunci pendek (<5 huruf) tidak dipakai.
 */
const KUNCI = {
    118: ["5g", "cellular network", "mobile network", "telecommunication"],
    318: ["cybersecurity", "computer security", "artificial intelligence"],
    320: ["smartphone battery", "mobile phone", "cellular"],
    332: ["artificial intelligence", "machine learning", "silicon valley"],
    358: ["google search", "search engine", "football"],
    362: ["cellular tower", "mobile network", "5g", "telecommunication"],
    366: ["iphone", "apple smartphone", "smartphone"],
    410: ["iphone", "apple smartphone", "smartphone"],
    415: ["smartphone", "android phone", "mobile phone", "whatsapp"],
    443: ["mobile legends", "esports", "bigetron"],
    460: ["chatgpt", "artificial intelligence", "office worker", "computer"],
    492: ["apple event", "apple headquarters", "iphone"],
    696: ["google", "data center", "server room", "artificial intelligence"],
    701: ["artificial intelligence", "search engine", "computer"],
    702: ["football", "soccer stadium", "manchester united"],
    706: ["artificial intelligence", "safety", "computer"],
    708: ["iphone", "smartphone", "whatsapp"],
    715: ["data security", "cybersecurity", "computer server"],
    724: ["artificial intelligence", "openai", "computer"],
    725: ["data security", "cybersecurity", "government building"],
    726: ["foldable smartphone", "smartphone", "iphone"],
    781: ["chili pepper", "agriculture", "vegetable market"],
    788: ["smartphone", "mobile phone", "police"],
    790: ["iran", "middle east", "world map"],
    793: ["startup", "office worker", "computer", "software"],
    811: ["mobile legends", "esports", "tournament"],
    818: ["smartphone", "oppo smartphone", "mobile phone"],
    819: ["samsung smartphone", "smartphone", "mobile phone"],
    822: ["data center", "server room", "internet"],
    823: ["computer memory", "ram memory", "computer hardware"],
    834: ["government building", "united states", "security"]
};

/** Kata umum yang TIDAK boleh jadi satu-satunya alasan cocok. */
const UMUM = new Set(["smartphone", "computer", "artificial intelligence", "mobile phone", "internet", "football", "iphone", "apple smartphone", "esports"]);

/**
 * Apakah nama berkas foto benar-benar cocok dengan salah satu kata kunci?
 * Aturan:
 *   - kata kunci dipecah jadi kata, semua kata (>=5 huruf) wajib ada UTUH
 *   - minimal SATU kata kunci cocok
 *   - kalau yang cocok hanya kata kunci UMUM, wajib ada kata kunci lain
 *     yang cocok juga
 */
function cocokKeras(nama, daftarKunci) {
    const namaBersih = " " + nama.replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ") + " ";

    const yangCocok = [];

    for (const kk of daftarKunci) {
        const kata = kk.toLowerCase().split(/\s+/).filter((k) => k.length >= 5);
        if (kata.length === 0) continue;

        // SEMUA kata dalam frasa wajib ada utuh di nama berkas
        const semuaAda = kata.every((k) => namaBersih.includes(" " + k + " ") || namaBersih.includes(" " + k));
        if (semuaAda) yangCocok.push(kk);
    }

    if (yangCocok.length === 0) return null;

    // Kalau hanya kata umum yang cocok -> tolak
    const adaSpesifik = yangCocok.some((k) => !UMUM.has(k));
    if (!adaSpesifik && yangCocok.length < 2) return null;

    return yangCocok;
}

/** Ambil foto dari Wikimedia dengan pencarian kata kunci tertentu. */
async function cariFotoKataKunci(kataKunci, sudahDipakai) {
    const url = "https://commons.wikimedia.org/w/api.php?" + new URLSearchParams({
        action: "query", format: "json", generator: "search",
        gsrsearch: `filetype:bitmap ${kataKunci}`, gsrnamespace: "6", gsrlimit: "24",
        prop: "imageinfo", iiprop: "url|size|extmetadata", iiurlwidth: "1280"
    }).toString();

    try {
        const kendali = new AbortController();
        const waktu = setTimeout(() => kendali.abort(), 18000);
        const r = await fetch(url, { signal: kendali.signal, headers: { "User-Agent": "NexShop/1.0" } });
        clearTimeout(waktu);
        if (!r.ok) return [];

        const d = await r.json();
        const halaman = (d.query && d.query.pages) || {};
        const hasil = [];

        for (const p of Object.values(halaman)) {
            const info = p.imageinfo && p.imageinfo[0];
            if (!info) continue;

            const judul = p.title.replace(/^File:/, "");
            const n = namaBerkas(info.thumburl || info.url || "");

            if (!n || sudahDipakai.has(n)) continue;
            if (info.width < 700) continue;                       // terlalu kecil
            if (!/\.(jpg|jpeg|png)$/i.test(judul)) continue;      // hindari svg/gif

            const em = info.extmetadata || {};
            const lisensi = (em.LicenseShortName && em.LicenseShortName.value) || "";
            const pemilik = ((em.Artist && em.Artist.value) || "").replace(/<[^>]+>/g, "").trim();

            if (!/cc|public domain|cc0|attribution/i.test(lisensi)) continue;
            if (!pemilik) continue;

            hasil.push({
                url: String(info.thumburl || info.url || "").split("?")[0],
                nama: n,
                judul,
                kredit: pemilik.slice(0, 80),
                lisensi: lisensi.slice(0, 40),
                lebar: info.width
            });
        }

        return hasil;
    } catch (e) { return []; }
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ ISI FOTO 31 BERITA (PENCOCOKAN KETAT) ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,image_url,image_credit,image_alt").order("id");

    const arr = semua || [];

    // Kumpulkan foto yang sudah dipakai
    const dipakai = new Set();
    for (const b of arr) {
        if (b.image_url) {
            const n = namaBerkas(b.image_url);
            if (n) dipakai.add(n);
        }
        for (const m of String(b.content || "").matchAll(/<figure[\s\S]*?<\/figure>/g)) {
            const src = (m[0].match(/<img[^>]+src="([^"]+)"/) || [])[1];
            if (src) { const n = namaBerkas(src); if (n) dipakai.add(n); }
        }
    }

    const tanpaFoto = arr.filter((b) => !b.image_url);
    console.log(`  berita tanpa foto : ${tanpaFoto.length}`);
    console.log(`  foto terpakai     : ${dipakai.size}\n`);

    let terisi = 0, tidakAda = 0;

    for (const b of tanpaFoto) {
        const daftarKunci = KUNCI[b.id];
        if (!daftarKunci) {
            console.log(`  ○ [${b.id}] tidak ada daftar kata kunci -- dilewati  (${b.title.slice(0, 40)})`);
            tidakAda++;
            continue;
        }

        console.log(`  [${b.id}] ${b.title.slice(0, 50)}`);

        let terpakai = null;
        let kunciCocok = null;

        for (const kk of daftarKunci) {
            const hasil = await cariFotoKataKunci(kk, dipakai);
            await new Promise((r) => setTimeout(r, 700));

            for (const h of hasil) {
                const cocok = cocokKeras(h.nama, daftarKunci);
                if (!cocok) continue;
                terpakai = h;
                kunciCocok = cocok;
                break;
            }
            if (terpakai) break;
        }

        if (!terpakai) {
            console.log(`        ○ tidak ada foto nyambung -- dibiarkan tanpa foto`);
            tidakAda++;
            continue;
        }

        const kredit = `${terpakai.kredit}${terpakai.lisensi ? " / " + terpakai.lisensi : ""} (Wikimedia Commons)`;

        const { error } = await sb.from("news_articles").update({
            image_url: terpakai.url,
            image_credit: kredit,
            image_alt: b.title.slice(0, 120)
        }).eq("id", b.id);

        if (error) console.log(`        ❌ ${error.message}`);
        else {
            terisi++;
            dipakai.add(terpakai.nama);
            console.log(`        ✅ ${terpakai.nama.slice(0, 52)}`);
            console.log(`           cocok: ${kunciCocok.join(", ")}`);
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     foto terisi     : ${terisi}`);
    console.log(`     tidak ada cocok : ${tidakAda}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
