/*
  CARI LEBIH BANYAK FOTO MPL/MLBB (KATA KUNCI KUAT)
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "banyttakin mpl id"
    "masih banyak foto yg ga tampil dan thumbnail foto berita gada"

  KEADAAN: 16 berita MPL masih tanpa foto. Gambar resmi Moonton hanya
  boleh dipakai SEKALI (aturan: foto tidak boleh kembar).

  CARA: cari lebih banyak foto MLBB dari Wikimedia dengan BANYAK variasi
  kata kunci, lalu saring dengan aturan KETAT:
    - nama berkas WAJIB memuat kata kunci kuat (mobile legends, mlbb, mpl)
    - TOLAK kalau memuat kata yang menandakan melenceng
      (flag, police, railway, firefox, museum, dll)
    - hanya lisensi bebas dengan pemilik jelas
    - tidak boleh sudah dipakai di berita lain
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

/** Kata kunci kuat. */
const KUAT = ["mobile legends", "mlbb", "mobile legend", "mpl", "moonton", "land of dawn"];

/** Kata yang menandakan foto melenceng. */
const TOLAK = ["flag of", "police", "polic", "railway", "station", "fireworks",
    "courthouse", "church", "cathedral", "mosque", "temple", "museum",
    "chattisgarh", "maluku", "pariwisata", "wamenparekraf", "kementerian",
    "wikipedia", "firefox", "browser", "map of", "coat of arms", "logo",
    "postage", "stamp", "coin", "banknote", "portrait of", "grave"];

/** Cari di Wikimedia. */
async function cari(kataKunci, sudahDipakai) {
    const url = "https://commons.wikimedia.org/w/api.php?" + new URLSearchParams({
        action: "query", format: "json", generator: "search",
        gsrsearch: `filetype:bitmap ${kataKunci}`, gsrnamespace: "6", gsrlimit: "50",
        prop: "imageinfo", iiprop: "url|size|extmetadata", iiurlwidth: "1280"
    }).toString();

    try {
        const kendali = new AbortController();
        const waktu = setTimeout(() => kendali.abort(), 20000);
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
            if (!KUAT.some((k) => n.includes(k))) continue;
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
                lisensi: lisensi.slice(0, 40)
            });
        }

        return hasil;
    } catch (e) { return []; }
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ CARI FOTO MPL LEBIH BANYAK ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,image_url").order("id");

    const arr = semua || [];

    const dipakai = new Set();
    for (const b of arr) {
        if (b.image_url) { const n = namaBerkas(b.image_url); if (n) dipakai.add(n); }
        for (const m of String(b.content || "").matchAll(/<figure[\s\S]*?<\/figure>/g)) {
            const src = (m[0].match(/<img[^>]+src="([^"]+)"/) || [])[1];
            if (src) { const n = namaBerkas(src); if (n) dipakai.add(n); }
        }
    }

    // Berita MPL tanpa foto
    const target = arr.filter((b) =>
        !b.image_url && /MPL|Mobile Legends|MLBB|Moonton|ONIC|EVOS|RRQ|Bigetron|Alter Ego|MSC|Land of Dawn|Savage/i.test(b.title)
    );

    console.log(`  berita MPL tanpa foto: ${target.length}\n`);

    // ── Cari dengan banyak variasi ──
    const VARIASI = [
        "Mobile Legends Bang Bang",
        "Mobile Legends esports",
        "MLBB tournament",
        "MLBB esports",
        "Mobile Legends game",
        "Mobile Legends competition",
        "Mobile Legends arena",
        "Mobile Legends match"
    ];

    const kandidat = [];

    for (const v of VARIASI) {
        const h = await cari(v, dipakai);
        console.log(`  "${v}" -> ${h.length} kandidat`);
        kandidat.push(...h);
        await new Promise((r) => setTimeout(r, 700));
    }

    // Buang duplikat
    const unik = new Map();
    for (const k of kandidat) {
        if (dipakai.has(k.nama)) continue;
        if (!unik.has(k.nama)) unik.set(k.nama, k);
    }
    const daftar = [...unik.values()];

    console.log(`\n  kandidat unik: ${daftar.length}\n`);
    daftar.forEach((k, i) => console.log(`  ${String(i + 1).padStart(2)}. ${k.nama.slice(0, 64)}`));

    if (target.length === 0 || daftar.length === 0) {
        console.log(`\n  (tidak ada yang bisa dipasang)\n`);
        return;
    }

    // ── Pasang ──
    console.log(`\n  ── PEMASANGAN ──\n`);

    let terpasang = 0;

    for (const b of target) {
        const k = daftar.shift();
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
            console.log(`  ✅ [${b.id}] ${k.nama.slice(0, 52)}`);
            console.log(`         ${b.title.slice(0, 56)}`);
        }
    }

    console.log(`\n  ═══ HASIL ═══`);
    console.log(`     foto terpasang : ${terpasang}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
