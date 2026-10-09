/*
  BEDAKAN FOTO XINET/NEXSHOP + PERBAIKI 3 FOTO MELENCENG
  ═══════════════════════════════════════════════════════════════════════

  DUA MASALAH:

  1. TIGA BERITA XINET/NEXSHOP PAKAI FOTO SAMA
     Pemilik toko: "foto berita gabole ada foto yg sama di berita yg beda"
     Perbaikan: setiap berita dapat tangkapan HALAMAN YANG BERBEDA:
       [115] "Xinet dan NexShop"      -> halaman produk Xinet
       [836] "Cara Xinet Memandang"   -> halaman utama Xinet
       [837] "NexShop sebagai Produk" -> halaman utama NexShop

  2. TIGA FOTO MELENCENG karena perbaikan otomatis yang salah
     [733] Marc Marquez / Sirkuit Mandalika -> foto Post Office Marquez, TX
     [788] wanita gasak ponsel bos          -> foto pakaian adat Melayu
     [817] Ubisoft tutup Rainbow Six Mobile -> foto Penutupan 100 Hari Wikipedia

     Ketiganya diperbaiki dengan kata kunci YANG DITENTUKAN MANUAL --
     bukan dari judul, karena judul memuat nama diri yang menyesatkan
     (Marquez = nama kota di Texas, "penutupan" = kata umum).
*/

const lib = require("./lib-berita.js");
const foto = require("./lib-foto-nyambung.js");

function intiFoto(url) {
    return String(url || "").split("?")[0].split("/").pop()
        .replace(/^\d+px-/, "").replace(/\.(jpg|jpeg|png|webp)$/i, "")
        .replace(/[-_ ]*\d+$/, "").replace(/[-_ ]+/g, " ")
        .toLowerCase().replace(/%2c|%26|%28|%29/g, " ").replace(/\s+/g, " ").trim().slice(0, 45);
}

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ BEDAKAN FOTO XINET + PERBAIKI 3 FOTO ═══\n`);

    // ══ 1. TANGKAPAN BERBEDA UNTUK TIAP BERITA XINET/NEXSHOP ══
    console.log(`  ── 1. BERITA XINET/NEXSHOP: tangkapan berbeda ──\n`);

    const PASANG = {
        115: { src: "/images/xinet-produk.webp",
               alt: "Halaman produk Xinet",
               caption: "Halaman produk Xinet yang memuat bidang usaha perusahaan",
               credit: "Tangkapan layar halaman produk Xinet (xinet.id)" },
        836: { src: "/images/xinet-situs-resmi.webp",
               alt: "Halaman utama situs resmi Xinet",
               caption: "Halaman utama situs resmi Xinet (xinet.id)",
               credit: "Tangkapan layar situs resmi Xinet" },
        837: { src: "/images/nexshop-situs-resmi.webp",
               alt: "Halaman utama situs resmi NexShop",
               caption: "Halaman utama situs resmi NexShop (nexshop.cloud)",
               credit: "Tangkapan layar situs resmi NexShop" }
    };

    for (const [id, g] of Object.entries(PASANG)) {
        const { data: b } = await sb.from("news_articles")
            .select("id,title,content").eq("id", Number(id)).single();
        if (!b) { console.log(`  ⏭  [${id}] tidak ada\n`); continue; }

        let htmlBaru = String(b.content || "")
            .replace(/<figure class="article-inline-image">[\s\S]*?<\/figure>/g, "");

        const paragraf = htmlBaru.split(/(?<=<\/p>)\s*/);
        const keluaran = [];
        let sudah = false;

        paragraf.forEach((p, i) => {
            keluaran.push(p);
            if (!sudah && i === 2) {
                sudah = true;
                keluaran.push(
                    `<figure class="article-inline-image">` +
                    `<img src="${g.src}" alt="${g.alt}" loading="lazy">` +
                    `<figcaption>${g.caption} <em>Foto: ${g.credit}</em></figcaption>` +
                    `</figure>`
                );
            }
        });

        htmlBaru = keluaran.join("\n");

        const { error } = await sb.from("news_articles").update({
            content: htmlBaru,
            image_url: g.src, image_alt: g.alt, image_credit: g.credit,
            image_source_url: null,
            updated_at: new Date().toISOString()
        }).eq("id", Number(id));

        if (!error) {
            console.log(`  ✅ [${id}] ${b.title.slice(0, 48)}`);
            console.log(`      -> ${g.src}\n`);
        }
    }

    // ══ 2. TIGA FOTO MELENCENG: kata kunci MANUAL ══
    console.log(`  ── 2. TIGA FOTO MELENCENG (kata kunci manual) ──\n`);

    const MANUAL = [
        { id: 733,
          sebab: "berita pembalap Marc Marquez / Sirkuit Mandalika, tapi foto kantor pos di kota Marquez, Texas",
          kunci: ["MotoGP motorcycle racing", "motorcycle racing circuit", "Mandalika circuit motorcycle"] },
        { id: 788,
          sebab: "berita pencurian ponsel, tapi foto pakaian adat Melayu",
          kunci: ["smartphone theft crime", "mobile phone stolen", "police investigation crime"] },
        { id: 817,
          sebab: "berita Ubisoft menutup game Rainbow Six Mobile, tapi foto 'Penutupan 100 Hari Wikipedia'",
          kunci: ["Ubisoft video game company", "mobile game application", "video game studio"] }
    ];

    // Foto yang sudah dipakai (mencegah kembar)
    const { data: semua } = await sb.from("news_articles").select("id,title,content,image_url");
    const terpakai = new Set();
    (semua || []).forEach((b) => {
        if (b.image_url) terpakai.add(intiFoto(b.image_url));
        [...String(b.content || "").matchAll(/<img[^>]+src="([^"]+)"/g)].forEach((m) => terpakai.add(intiFoto(m[1])));
    });

    let diganti = 0, dibuang = 0;

    for (const m of MANUAL) {
        const b = (semua || []).find((x) => x.id === m.id);
        if (!b) { console.log(`  ⏭  [${m.id}] tidak ada\n`); continue; }

        if (b.image_url) terpakai.delete(intiFoto(b.image_url));

        console.log(`  ── [${m.id}] ${b.title.slice(0, 50)}`);
        console.log(`      sebab: ${m.sebab.slice(0, 76)}`);

        let pilih = [];
        for (const kunci of m.kunci) {
            const r = await foto.cariFoto(kunci, kunci, { maks: 5 }).catch(() => []);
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
            // Tidak ada pengganti -> buang fotonya
            const htmlBaru = String(b.content || "")
                .replace(/<figure class="article-inline-image">[\s\S]*?<\/figure>/g, "");
            const { error } = await sb.from("news_articles").update({
                content: htmlBaru,
                image_url: null, image_alt: null, image_credit: null, image_source_url: null,
                updated_at: new Date().toISOString()
            }).eq("id", m.id);
            if (!error) { dibuang++; console.log(`      ○ foto dibuang (tidak ada pengganti tepat)\n`); }
            continue;
        }

        let htmlBaru = String(b.content || "");
        let n = 0;
        const adaFigure = /<figure class="article-inline-image"/.test(htmlBaru);

        if (adaFigure) {
            htmlBaru = htmlBaru.replace(/<figure class="article-inline-image">[\s\S]*?<\/figure>/g, () => {
                if (n >= pilih.length) return "";
                const f = pilih[n++];
                return `<figure class="article-inline-image">` +
                    `<img src="${f.url}" alt="${f.judul}" loading="lazy">` +
                    `<figcaption>${f.judul.replace(/\.(jpg|jpeg|png|webp)$/i, "").replace(/_/g, " ")} ` +
                    `<em>Foto: ${f.kredit} / ${f.lisensi} (Wikimedia Commons)</em></figcaption>` +
                    `</figure>`;
            });
        } else {
            const paragraf = htmlBaru.split(/(?<=<\/p>)\s*/);
            const keluaran = [];
            const selang = Math.max(2, Math.floor(paragraf.length / (pilih.length + 1)));
            paragraf.forEach((p, i) => {
                keluaran.push(p);
                if (i > 0 && i % selang === 0 && n < pilih.length) {
                    const f = pilih[n++];
                    keluaran.push(`<figure class="article-inline-image">` +
                        `<img src="${f.url}" alt="${f.judul}" loading="lazy">` +
                        `<figcaption>${f.judul.replace(/\.(jpg|jpeg|png|webp)$/i, "").replace(/_/g, " ")} ` +
                        `<em>Foto: ${f.kredit} / ${f.lisensi} (Wikimedia Commons)</em></figcaption>` +
                        `</figure>`);
                }
            });
            htmlBaru = keluaran.join("\n");
        }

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
            pilih.forEach((f) => console.log(`      ✅ ${f.judul.slice(0, 54)}`));
            console.log("");
        }
        await new Promise((r) => setTimeout(r, 600));
    }

    console.log(`     diganti: ${diganti} | dibuang: ${dibuang}\n`);

    // ══ VERIFIKASI ══
    const { data: akhir } = await sb.from("news_articles").select("id,title,image_url,image_credit,content");

    const hitungInti = {};
    (akhir || []).forEach((b) => {
        if (b.image_url) { const i = intiFoto(b.image_url); hitungInti[i] = (hitungInti[i] || 0) + 1; }
    });

    const kembar = Object.entries(hitungInti).filter(([, n]) => n > 1);

    console.log(`  ═══ VERIFIKASI ═══`);
    console.log(`     total berita : ${(akhir || []).length}`);
    console.log(`     berfoto      : ${(akhir || []).filter((b) => b.image_url).length}`);
    console.log(`     foto kembar  : ${kembar.length}  (harus 0)`);
    if (kembar.length) kembar.forEach(([k, n]) => console.log(`       ${k} x${n}`));

    console.log(`\n     berita Xinet/NexShop:`);
    (akhir || []).filter((b) => /xinet|nexshop/i.test(b.title)).forEach((b) => {
        console.log(`       [${b.id}] ${b.title.slice(0, 46)}`);
        console.log(`           ${(b.image_url || "-").slice(0, 54)}`);
    });
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
