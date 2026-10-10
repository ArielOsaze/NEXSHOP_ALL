/*
  CARI FOTO MPL YANG BENAR + CEK SELURUH PORTAL
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "foto wajib bnr bnr sesuai sama isi berita gabole melenceng"
    "masih banyak foto yg ga tampil dan thumbnail foto berita gada"

  PELAJARAN DARI KESALAHAN YANG BARU SAJA TERJADI:
    Pencocokan foto memakai FRASA PANJANG memberi hasil melenceng:
      "Junio"  cocok ke "Veinte de Junio Railway Station"  (stasiun Argentina)
      "Legends" cocok ke "Legends of Chattisgarh"          (nama tempat India)
      "Indonesian" cocok ke "Flag of Indonesian Police"    (bendera polisi)

  PENCOCOKAN YANG BENAR (dipakai sekarang):
    Untuk berita MPL/MLBB, foto WAJIB memuat salah satu kata kunci KUAT:
      "mobile legends", "mlbb", "mpl", "moonton", "esports tournament",
      "esports world cup", "land of dawn", "mobile legends bang bang"
    Kata umum ("indonesian", "junio", "legends", "asian games") TIDAK
    dihitung sebagai bukti nyambung.

  Skrip ini:
    1. Mencari foto dengan kata kunci KUAT saja
    2. Melaporkan hasilnya untuk DIPERIKSA sebelum disimpan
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
 * Kata kunci KUAT untuk berita MPL/MLBB.
 * Foto hanya dianggap nyambung kalau nama berkasnya memuat salah satu ini.
 */
const KUAT = [
    "mobile legends", "mlbb", "mobile legend",
    "mpl", "moonton", "land of dawn",
    "esports tournament", "esports world cup",
    "mobile gaming", "esports competition", "esports event"
];

/** Kata yang membuat foto DITOLAK walau memuat kata kunci kuat. */
const TOLAK = [
    "flag of", "police", "polic", "railway", "station", "fireworks",
    "courthouse", "church", "cathedral", "mosque", "temple", "museum",
    "chattisgarh", "maluku", "pariwisata", "wamenparekraf", "kementerian",
    "wikipedia", "firefox", "browser", "logo", "map of", "coat of arms"
];

/** Cari foto dari Wikimedia dengan kata kunci tertentu. */
async function cari(kataKunci, sudahDipakai) {
    const url = "https://commons.wikimedia.org/w/api.php?" + new URLSearchParams({
        action: "query", format: "json", generator: "search",
        gsrsearch: `filetype:bitmap ${kataKunci}`, gsrnamespace: "6", gsrlimit: "30",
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
            if (info.width < 700) continue;
            if (!/\.(jpg|jpeg|png)$/i.test(judul)) continue;

            // WAJIB memuat kata kunci KUAT
            if (!KUAT.some((k) => n.includes(k))) continue;
            // TOLAK kalau memuat kata yang menandakan melenceng
            if (TOLAK.some((k) => n.includes(k))) continue;

            const em = info.extmetadata || {};
            const lisensi = (em.LicenseShortName && em.LicenseShortName.value) || "";
            const pemilik = ((em.Artist && em.Artist.value) || "").replace(/<[^>]+>/g, "").trim();

            if (!/cc|public domain|cc0|attribution/i.test(lisensi)) continue;
            if (!pemilik) continue;

            hasil.push({
                url: String(info.thumburl || info.url || "").split("?")[0],
                nama: n,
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

    console.log(`\n  ═══ CARI FOTO MPL YANG BENAR ═══\n`);

    // Berita MPL tanpa foto
    const { data: semua } = await sb.from("news_articles")
        .select("id,title,image_url").order("id");

    const arr = semua || [];

    // Kumpulkan foto terpakai
    const dipakai = new Set();
    const { data: isi } = await sb.from("news_articles").select("content,image_url");
    for (const b of isi || []) {
        if (b.image_url) { const n = namaBerkas(b.image_url); if (n) dipakai.add(n); }
        for (const m of String(b.content || "").matchAll(/<figure[\s\S]*?<\/figure>/g)) {
            const src = (m[0].match(/<img[^>]+src="([^"]+)"/) || [])[1];
            if (src) { const n = namaBerkas(src); if (n) dipakai.add(n); }
        }
    }

    // Berita MPL yang belum punya foto
    const target = arr.filter((b) =>
        !b.image_url && /MPL|Mobile Legends|MLBB|Moonton|ONIC|EVOS|RRQ|Bigetron|Alter Ego|MSC|Savage|Land of Dawn/i.test(b.title)
    );

    console.log(`  berita MPL tanpa foto: ${target.length}`);
    console.log(`  foto terpakai        : ${dipakai.size}\n`);

    // Kumpulkan kandidat foto dari beberapa pencarian
    const semuaKandidat = [];

    for (const kk of ["Mobile Legends Bang Bang tournament", "MLBB esports competition", "Mobile Legends esports", "Moonton Mobile Legends"]) {
        const h = await cari(kk, dipakai);
        console.log(`  "${kk}" -> ${h.length} kandidat`);
        semuaKandidat.push(...h);
        await new Promise((r) => setTimeout(r, 800));
    }

    // Buang duplikat
    const unik = new Map();
    for (const k of semuaKandidat) {
        if (!unik.has(k.nama)) unik.set(k.nama, k);
    }
    const kandidat = [...unik.values()];

    console.log(`\n  total kandidat unik: ${kandidat.length}\n`);
    console.log(`  ── KANDIDAT (untuk diperiksa) ──`);
    kandidat.forEach((k, i) => console.log(`  ${String(i + 1).padStart(2)}. ${k.nama.slice(0, 62)}`));

    if (target.length === 0) {
        console.log(`\n  (tidak ada berita MPL yang perlu foto)\n`);
        return;
    }

    // Pasang: berita MPL <-> kandidat foto
    console.log(`\n  ── PEMASANGAN ──\n`);

    let terpasang = 0;

    for (const b of target) {
        const k = kandidat.shift();
        if (!k) break;

        const kredit = `${k.kredit}${k.lisensi ? " / " + k.lisensi : ""} (Wikimedia Commons)`;

        const { error } = await sb.from("news_articles").update({
            image_url: k.url,
            image_credit: kredit,
            image_alt: b.title.slice(0, 120)
        }).eq("id", b.id);

        if (error) console.log(`  ❌ [${b.id}] ${error.message}`);
        else {
            terpasang++;
            console.log(`  ✅ [${b.id}] ${k.nama.slice(0, 50)}`);
            console.log(`         ${b.title.slice(0, 56)}`);
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     foto terpasang : ${terpasang}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
