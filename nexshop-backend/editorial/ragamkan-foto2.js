/*
  RAGAMKAN FOTO DENGAN CARA YANG BENAR (AMBIL SEKALIGUS)
  ═══════════════════════════════════════════════════════════════════════

  KENAPA CARA SEBELUMNYA GAGAL:

  Cara lama mencari foto satu per satu untuk tiap berita yang bentrok, lalu
  MENOLAK foto yang URL-nya sudah terpakai. Akibatnya: dari 12 kata kunci
  variasi, hampir semuanya sudah terpakai, jadi puluhan berita gagal
  mendapat foto baru. Selain itu satu permintaan per berita = lambat
  (2 detik x ratusan = berjam-jam).

  CARA BARU:
    1. Ambil BANYAK foto sekaligus per kata kunci (30 foto, bukan 1)
    2. Kumpulkan jadi kolam foto
    3. Bagikan kolam itu ke berita yang fotonya bentrok -- satu foto per
       berita, tidak ada yang dipakai dua kali

  Jadi jumlah foto yang tersedia jauh lebih banyak daripada jumlah berita
  yang perlu diganti, dan tidak ada permintaan yang sia-sia.
*/

const lib = require("./lib-berita.js");

// Kata kunci yang menghasilkan banyak foto di Wikimedia Commons
const KATA = [
    "esports tournament stage",
    "gaming keyboard rgb",
    "computer programming code",
    "server room data center",
    "smartphone mobile phone",
    "artificial intelligence robot",
    "office workspace laptop",
    "fiber optic cable internet",
    "video game controller",
    "technology conference",
    "circuit board electronics",
    "cloud computing server",
    "video game arcade",
    "person using computer",
    "network switch router",
    "microchip processor",
    "laptop screen code",
    "drone technology",
    "virtual reality headset",
    "cybersecurity lock",
    "data visualization screen",
    "mobile gaming phone",
    "keyboard typing hands",
    "monitor display setup",
    "tablet device hand",
    "camera lens closeup",
    "electric vehicle charging",
    "solar panel energy",
    "laboratory research",
    "satellite space technology"
];

function tunggu(ms) { return new Promise((r) => setTimeout(r, ms)); }

/** Ambil BANYAK foto sekaligus untuk satu kata kunci */
function ambilBanyak(kata, maks = 30) {
    return new Promise((selesai) => {
        const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search` +
            `&gsrsearch=${encodeURIComponent(kata)}&gsrnamespace=6&gsrlimit=${maks}` +
            `&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=1200`;
        lib.ambil(url).then((teks) => {
            try {
                const j = JSON.parse(teks);
                const halaman = j.query && j.query.pages ? Object.values(j.query.pages) : [];
                const keluar = [];
                for (const h of halaman) {
                    const info = h.imageinfo && h.imageinfo[0];
                    if (!info) continue;
                    if ((info.width || 0) < 900) continue;
                    const judul = String(h.title || "").toLowerCase();
                    if (/logo|icon|map|flag|coat_of_arms|diagram|chart|graph|svg/.test(judul)) continue;
                    const m = info.extmetadata || {};
                    keluar.push({
                        url: (info.thumburl || info.url).split("?")[0],
                        kredit: String((m.Artist && m.Artist.value) || "Wikimedia Commons").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 60),
                        lisensi: String((m.LicenseShortName && m.LicenseShortName.value) || "CC").replace(/<[^>]+>/g, " ").trim().slice(0, 30),
                        halaman: info.descriptionurl || ""
                    });
                }
                selesai(keluar);
            } catch (e) { selesai([]); }
        }).catch(() => selesai([]));
    });
}

(async () => {
    const sb = lib.db();
    const { data: semua } = await sb.from("news_articles")
        .select("id, title, category, image_url")
        .not("image_url", "is", null);

    // ── Siapa yang perlu diganti? ──
    const perUrl = {};
    semua.forEach((b) => {
        const u = (b.image_url || "").split("?")[0];
        (perUrl[u] = perUrl[u] || []).push(b);
    });
    const perlu = [];
    Object.values(perUrl).forEach((daftar) => {
        for (let i = 1; i < daftar.length; i++) perlu.push(daftar[i]);
    });

    console.log(`\n  ═══ FOTO BERULANG ═══`);
    console.log(`    total berita   : ${semua.length}`);
    console.log(`    URL unik       : ${Object.keys(perUrl).length}`);
    console.log(`    perlu diganti  : ${perlu.length}`);

    if (!perlu.length) { console.log(`\n    ✅ tidak ada foto berulang\n`); return; }

    // ── Kumpulkan kolam foto ──
    console.log(`\n  ═══ KUMPULKAN FOTO (${KATA.length} kata kunci) ═══\n`);
    const terpakai = new Set(Object.keys(perUrl));
    const kolam = [];

    for (const kata of KATA) {
        if (kolam.length >= perlu.length * 2) break;   // cukup, berhenti
        const hasil = await ambilBanyak(kata, 30);
        let baru = 0;
        for (const f of hasil) {
            if (terpakai.has(f.url)) continue;
            terpakai.add(f.url);
            kolam.push(f);
            baru++;
        }
        console.log(`    ${String(kolam.length).padStart(4)} foto (+${String(baru).padStart(2)})  "${kata}"`);
        await tunggu(1500);
    }

    console.log(`\n    KOLAM: ${kolam.length} foto untuk ${perlu.length} berita  ${kolam.length >= perlu.length ? "✅ cukup" : "⚠️ kurang"}`);

    // ── Bagikan ──
    console.log(`\n  ═══ BAGIKAN FOTO ═══\n`);
    let berhasil = 0, gagal = 0;

    for (let i = 0; i < perlu.length; i++) {
        const b = perlu[i];
        const f = kolam[i];
        if (!f) {
            gagal++;
            continue;
        }
        const { error } = await sb.from("news_articles").update({
            image_url: f.url,
            image_credit: `${f.kredit} · ${f.lisensi} · Wikimedia Commons`
        }).eq("id", b.id);

        if (error) { gagal++; console.log(`    ❌ ${error.message.slice(0, 44)}`); }
        else {
            berhasil++;
            if (i < 6 || i % 20 === 0) {
                console.log(`    ✅ ${f.kredit.slice(0, 24).padEnd(24)} ${b.title.slice(0, 38)}`);
            }
        }
    }

    // ── Verifikasi ──
    const { data: akhir } = await sb.from("news_articles").select("image_url").not("image_url", "is", null);
    const unik = new Set(akhir.map((b) => (b.image_url || "").split("?")[0]));

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`    diganti        : ${berhasil}`);
    console.log(`    gagal          : ${gagal}`);
    console.log(`    URL unik       : ${unik.size} dari ${akhir.length}`);
    console.log(`    masih berulang : ${akhir.length - unik.size}  ${akhir.length === unik.size ? "✅ SEMUA UNIK" : "⚠️"}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
