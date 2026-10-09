/*
  PERBAIKAN PENUTUP
  ═══════════════════════════════════════════════════════════════════════

  SISA MASALAH dari pemeriksaan akhir:

    1. FOTO KEMBAR (1 jenis)
       "xinet-situs-resmi.webp" dipakai di berita 115 DAN 836.
       Pemilik toko: "foto berita gabole ada foto yg sama di berita yg beda"
       Perbaikan: berita 115 diganti dengan tangkapan halaman LAIN dari
       situs Xinet (halaman produk), bukan halaman utama.

    2. FOTO MELENCENG (2 berita, bukan positif palsu)
       [459] "Apple Gelar Welcome Home, Ada Smart Home" -> foto KAMERA
       [496] "POCO F9 Series Siap Meluncur"             -> foto "thumbnail.jpg"
       Perbaikan: cari pengganti dengan kata kunci yang tepat.

  CATATAN: temuan lain di laporan pemeriksa adalah POSITIF PALSU --
  pemeriksa otomatis menilainya melenceng padahal nyambung:
      "Antivirus" -> "Cybersecurity"        (nyambung)
      "AI dan Keamanan" -> "Cybersecurity"  (nyambung)
      "FIFA ASEAN Cup" -> "Football"        (nyambung)
  Karena itu tidak semuanya diganti -- hanya yang benar-benar salah.
*/

const lib = require("./lib-berita.js");
const foto = require("./lib-foto-nyambung.js");
const format = require("./lib-format-berita.js");

function intiFoto(url) {
    return String(url || "").split("?")[0].split("/").pop()
        .replace(/^\d+px-/, "").replace(/\.(jpg|jpeg|png|webp)$/i, "")
        .replace(/[-_ ]*\d+$/, "").replace(/[-_ ]+/g, " ")
        .toLowerCase().replace(/%2c|%26|%28|%29/g, " ").replace(/\s+/g, " ").trim().slice(0, 45);
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ PERBAIKAN PENUTUP ═══\n`);

    // ── Foto yang sudah dipakai (mencegah kembar baru) ──
    const { data: semua } = await sb.from("news_articles").select("id,title,content,image_url");
    const terpakai = new Set();
    (semua || []).forEach((b) => {
        if (b.image_url) terpakai.add(intiFoto(b.image_url));
        [...String(b.content || "").matchAll(/<img[^>]+src="([^"]+)"/g)].forEach((m) => terpakai.add(intiFoto(m[1])));
    });

    // ══ 1. BERITA 115: ganti agar tidak kembar dengan 836 ══
    console.log(`  ── 1. BERITA 115 (foto kembar dengan 836) ──\n`);

    const { data: b115 } = await sb.from("news_articles")
        .select("id,title,content").eq("id", 115).single();

    if (b115) {
        // Pakai tangkapan portal reseller -- masih tentang Xinet/NexShop
        // tapi halaman yang berbeda, jadi tidak kembar.
        const ganti = {
            src: "/images/nexshop-portal-reseller.webp",
            alt: "Portal reseller NexShop, produk Xinet",
            caption: "Halaman portal reseller NexShop yang dikelola Xinet",
            credit: "Tangkapan layar portal reseller NexShop"
        };

        let htmlBaru = String(b115.content || "");
        let n = 0;
        htmlBaru = htmlBaru.replace(/<figure class="article-inline-image">[\s\S]*?<\/figure>/g, () => {
            if (n++ > 0) return "";   // hanya foto pertama yang diganti
            return `<figure class="article-inline-image">` +
                `<img src="${ganti.src}" alt="${ganti.alt}" loading="lazy">` +
                `<figcaption>${ganti.caption} <em>Foto: ${ganti.credit}</em></figcaption>` +
                `</figure>`;
        });

        const { error } = await sb.from("news_articles").update({
            content: htmlBaru,
            image_url: ganti.src,
            image_alt: ganti.alt,
            image_credit: ganti.credit,
            updated_at: new Date().toISOString()
        }).eq("id", 115);

        if (!error) {
            terpakai.delete("xinet situs resmi");
            terpakai.add(intiFoto(ganti.src));
            console.log(`  ✅ [115] foto diganti: ${ganti.src}`);
            console.log(`     ${b115.title.slice(0, 54)}\n`);
        } else {
            console.log(`  ❌ [115] ${error.message.slice(0, 50)}\n`);
        }
    }

    // ══ 2. FOTO YANG BENAR-BENAR MELENCENG ══
    console.log(`  ── 2. FOTO MELENCENG ──\n`);

    const MELENCENG = [
        { id: 459, sebab: "berita smart home Apple tapi foto kamera digital",
          kunci: ["smart home device automation", "home automation technology"] },
        { id: 496, sebab: "berita POCO F9 tapi foto bernama 'thumbnail' tanpa keterangan",
          kunci: ["Xiaomi POCO smartphone", "POCO mobile phone"] }
    ];

    let diganti = 0, dibuang = 0;

    for (const m of MELENCENG) {
        const b = (semua || []).find((x) => x.id === m.id);
        if (!b) { console.log(`  ⏭  [${m.id}] tidak ada\n`); continue; }

        // Buang foto lamanya dari daftar terpakai
        if (b.image_url) terpakai.delete(intiFoto(b.image_url));

        console.log(`  ── [${m.id}] ${b.title.slice(0, 52)}`);
        console.log(`     sebab: ${m.sebab}`);

        let pilih = [];
        for (const kunci of m.kunci) {
            const r = await foto.cariFoto(kunci, kunci, { maks: 4 }).catch(() => []);
            for (const f of r) {
                const i = intiFoto(f.url);
                if (terpakai.has(i)) continue;
                terpakai.add(i);
                pilih.push(f);
                if (pilih.length >= 3) break;
            }
            if (pilih.length >= 3) break;
        }

        if (pilih.length === 0) {
            const htmlBaru = String(b.content || "")
                .replace(/<figure class="article-inline-image">[\s\S]*?<\/figure>/g, "");
            const { error } = await sb.from("news_articles").update({
                content: htmlBaru,
                image_url: null, image_alt: null, image_credit: null, image_source_url: null,
                updated_at: new Date().toISOString()
            }).eq("id", m.id);
            if (!error) { dibuang++; console.log(`     ○ foto dibuang (tidak ada pengganti)\n`); }
            continue;
        }

        let htmlBaru = String(b.content || "");
        let n = 0;
        htmlBaru = htmlBaru.replace(/<figure class="article-inline-image">[\s\S]*?<\/figure>/g, () => {
            if (n >= pilih.length) return "";
            const f = pilih[n++];
            return `<figure class="article-inline-image">` +
                `<img src="${f.url}" alt="${f.judul}" loading="lazy">` +
                `<figcaption>${f.judul.replace(/\.(jpg|jpeg|png|webp)$/i, "").replace(/_/g, " ")} ` +
                `<em>Foto: ${f.kredit} / ${f.lisensi} (Wikimedia Commons)</em></figcaption>` +
                `</figure>`;
        });

        const utama = pilih[0];
        const { error } = await sb.from("news_articles").update({
            content: htmlBaru,
            image_url: utama.url,
            image_alt: utama.judul,
            image_credit: `${utama.kredit} / ${utama.lisensi} (Wikimedia Commons)`,
            image_source_url: utama.halaman,
            updated_at: new Date().toISOString()
        }).eq("id", m.id);

        if (!error) {
            diganti++;
            pilih.forEach((f) => console.log(`     ✅ ${f.judul.slice(0, 58)}`));
            console.log("");
        }
        await new Promise((r) => setTimeout(r, 600));
    }

    console.log(`     diganti: ${diganti} | dibuang: ${dibuang}\n`);

    // ══ VERIFIKASI ══
    const { data: akhir } = await sb.from("news_articles").select("id,content,image_url,author");
    const total = (akhir || []).length;
    const panjangArr = (akhir || []).map((b) => format.panjangTeks(b.content)).sort((a, b) => a - b);

    const hitungInti = {};
    (akhir || []).forEach((b) => {
        if (b.image_url) { const i = intiFoto(b.image_url); hitungInti[i] = (hitungInti[i] || 0) + 1; }
    });

    const berfoto = (akhir || []).filter((b) => b.image_url).length;
    const duaFoto = (akhir || []).filter((b) => (String(b.content || "").match(/article-inline-image/g) || []).length >= 2).length;

    console.log(`  ═══ HASIL ═══`);
    console.log(`     total berita     : ${total}`);
    console.log(`     berfoto          : ${berfoto}`);
    console.log(`     dengan 2+ foto   : ${duaFoto}`);
    console.log(`     foto kembar      : ${Object.values(hitungInti).filter((n) => n > 1).length}  (harus 0)`);
    console.log(`     panjang tengah   : ${panjangArr[Math.floor(total / 2)]}`);
    console.log(`     terpendek        : ${panjangArr[0]}`);
    console.log(`     di bawah 1500    : ${panjangArr.filter((p) => p < 1500).length}`);
    console.log(`     penulis non-editorial: ${(akhir || []).filter((b) => b.author !== "NexShop Editorial").length}`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
