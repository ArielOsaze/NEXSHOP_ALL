/*
  KEMBALIKAN FOTO YANG RUSAK AKIBAT PERBAIKAN OTOMATIS
  ═══════════════════════════════════════════════════════════════════════

  MASALAH: skrip perbaikan otomatis baru saja MENGGANTI foto dengan yang
  JAUH LEBIH BURUK, karena mencari kata kunci dari judul tanpa memahami
  artinya. Contoh nyata:

    berita "NexShop sebagai Produk Xinet"
      -> foto "Pantai Xinet, Mallorca"     (Xinet cuma nama pantai!)

    berita "Marc Marquez Sirkuit Mandalika"
      -> foto "Post Office, Marquez, TX"   (Marquez cuma nama kota!)

    berita "Ubisoft Tutup Rainbow Six Mobile"
      -> foto "Penutupan 100 Hari Wikipedia" (kata "penutupan" cocok)

    berita "wanita gasak ponsel bos"
      -> foto "Pakaian adat Melayu Deli"   (tidak nyambung sama sekali)

  Pelajaran: mencari foto dari kata judul saja BERBAHAYA, karena banyak
  nama diri juga merupakan kata biasa (Marquez = nama kota, Xinet = nama
  pantai). Pendekatan itu hanya boleh dipakai untuk topik yang jelas.

  Skrip ini MENGEMBALIKAN foto-foto itu:
    - Berita Xinet/NexShop -> tangkapan layar situs resmi (paling tepat)
    - Berita lain          -> foto sebelumnya dari berkas cadangan
*/

const fs = require("fs");
const path = require("path");
const lib = require("./lib-berita.js");

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ KEMBALIKAN FOTO YANG RUSAK ═══\n`);

    // ── 1. Berita Xinet/NexShop: pasang kembali tangkapan situs resmi ──
    console.log(`  ── 1. BERITA XINET/NEXSHOP ──\n`);

    const PASANG = [
        { cocok: /xinet/i, src: "/images/xinet-situs-resmi.webp",
          alt: "Halaman utama situs resmi Xinet",
          caption: "Halaman utama situs resmi Xinet (xinet.id)",
          credit: "Tangkapan layar situs resmi Xinet" },
        { cocok: /nexshop/i, src: "/images/nexshop-situs-resmi.webp",
          alt: "Halaman utama situs resmi NexShop",
          caption: "Halaman utama situs resmi NexShop (nexshop.cloud)",
          credit: "Tangkapan layar situs resmi NexShop" }
    ];

    const { data: beritaXinet } = await sb.from("news_articles")
        .select("id,title,content")
        .or("title.ilike.%Xinet%,title.ilike.%NexShop%");

    let dipulihkan = 0;

    for (const b of beritaXinet || []) {
        const aturan = PASANG.find((p) => p.cocok.test(b.title));
        if (!aturan) continue;

        // Buang SEMUA figure lama, pasang tangkapan situs resmi
        let htmlBaru = String(b.content || "")
            .replace(/<figure class="article-inline-image">[\s\S]*?<\/figure>/g, "");

        const paragraf = htmlBaru.split(/(?<=<\/p>)\s*/);
        const keluaran = [];
        let sudah = false;

        paragraf.forEach((p, i) => {
            keluaran.push(p);
            // Sisipkan setelah paragraf kedua
            if (!sudah && i === 2) {
                sudah = true;
                keluaran.push(
                    `<figure class="article-inline-image">` +
                    `<img src="${aturan.src}" alt="${aturan.alt}" loading="lazy">` +
                    `<figcaption>${aturan.caption} <em>Foto: ${aturan.credit}</em></figcaption>` +
                    `</figure>`
                );
            }
        });

        htmlBaru = keluaran.join("\n");
        if (!sudah) {
            htmlBaru += `\n<figure class="article-inline-image">` +
                `<img src="${aturan.src}" alt="${aturan.alt}" loading="lazy">` +
                `<figcaption>${aturan.caption} <em>Foto: ${aturan.credit}</em></figcaption>` +
                `</figure>`;
        }

        const { error } = await sb.from("news_articles").update({
            content: htmlBaru,
            image_url: aturan.src,
            image_alt: aturan.alt,
            image_credit: aturan.credit,
            image_source_url: null,
            updated_at: new Date().toISOString()
        }).eq("id", b.id);

        if (!error) {
            dipulihkan++;
            console.log(`  ✅ [${b.id}] ${b.title.slice(0, 50)}`);
            console.log(`      -> ${aturan.src}\n`);
        }
    }

    // ── 2. Berita lain: kembalikan dari cadangan ──
    console.log(`  ── 2. BERITA LAIN (dari cadangan) ──\n`);

    const cadangan = path.join(__dirname, "cadangan-foto-lama.json");
    if (!fs.existsSync(cadangan)) {
        console.log(`  ⚠️  cadangan tidak ada: ${path.basename(cadangan)}\n`);
    } else {
        const data = JSON.parse(fs.readFileSync(cadangan, "utf8"));
        const peta = new Map((data.berita || []).map((b) => [b.id, b]));

        // Berita yang fotonya baru saja diganti dan perlu dikembalikan
        const KEMBALIKAN = [733, 788, 817];

        let kembali = 0;

        for (const id of KEMBALIKAN) {
            const lama = peta.get(id);
            if (!lama || !lama.image_url) {
                console.log(`  ⏭  [${id}] tidak ada di cadangan\n`);
                continue;
            }

            const { data: sekarang } = await sb.from("news_articles")
                .select("id,title,content").eq("id", id).single();
            if (!sekarang) continue;

            console.log(`  ── [${id}] ${sekarang.title.slice(0, 50)}`);
            console.log(`      foto cadangan: ${lama.image_url.split("/").pop().slice(0, 54)}`);

            // Pasang kembali foto lama sebagai gambar utama
            let htmlBaru = String(sekarang.content || "")
                .replace(/<figure class="article-inline-image">[\s\S]*?<\/figure>/g, "");

            // Sisipkan foto lama
            const paragraf = htmlBaru.split(/(?<=<\/p>)\s*/);
            const keluaran = [];
            let sudah = false;

            paragraf.forEach((p, i) => {
                keluaran.push(p);
                if (!sudah && i === 2) {
                    sudah = true;
                    keluaran.push(
                        `<figure class="article-inline-image">` +
                        `<img src="${lama.image_url}" alt="" loading="lazy">` +
                        `<figcaption>Foto: ${lama.image_credit || "Wikimedia Commons"}</figcaption>` +
                        `</figure>`
                    );
                }
            });

            htmlBaru = keluaran.join("\n");

            const { error } = await sb.from("news_articles").update({
                content: htmlBaru,
                image_url: lama.image_url,
                image_alt: null,
                image_credit: lama.image_credit,
                updated_at: new Date().toISOString()
            }).eq("id", id);

            if (!error) {
                kembali++;
                console.log(`      ✅ dikembalikan\n`);
            }
        }

        console.log(`     dikembalikan: ${kembali}\n`);
    }

    // ── Verifikasi ──
    const { data: akhir } = await sb.from("news_articles").select("id,title,image_url,image_credit");
    const berfoto = (akhir || []).filter((b) => b.image_url).length;
    const xinetNex = (akhir || []).filter((b) => /xinet|nexshop/i.test(b.title));

    console.log(`  ═══ VERIFIKASI ═══`);
    console.log(`     total berita: ${(akhir || []).length} | berfoto: ${berfoto}\n`);
    console.log(`     berita Xinet/NexShop:`);
    xinetNex.forEach((b) => {
        console.log(`       [${b.id}] ${b.title.slice(0, 48)}`);
        console.log(`           ${(b.image_url || "-").slice(0, 56)}`);
        console.log(`           kredit: ${(b.image_credit || "-").slice(0, 50)}`);
    });
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
