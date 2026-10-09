/*
  PULIHKAN TANGKAPAN SITUS RESMI XINET & NEXSHOP
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "xinet atau nexshop harusnya pake capture web yg berhubungan lah dri
     xinet.id sama nexshop.cloud"

  MASALAH: saat perbaikan foto terakhir, berita Xinet/NexShop ikut diganti
  fotonya dengan foto umum. Padahal untuk berita ini, foto yang PALING
  berhubungan adalah TANGKAPAN LAYAR situs resmi perusahaan itu sendiri --
  halaman yang memang sedang dibahas.

  Tangkapan itu sudah dibuat dan tersimpan di nexshop-frontend/images/:
    - xinet-situs-resmi.webp      (halaman utama xinet.id)
    - nexshop-situs-resmi.webp    (halaman utama nexshop.cloud)
    - nexshop-portal-reseller.webp (portal reseller)

  Skrip ini memasang kembali tangkapan tersebut ke berita Xinet/NexShop,
  dengan kredit yang benar.
*/

const lib = require("./lib-berita.js");
const format = require("./lib-format-berita.js");

const PASANG = [
    { cocok: /xinet/i, utama: 0, urutan: [
        { src: "/images/xinet-situs-resmi.webp", alt: "Halaman utama situs resmi Xinet",
          caption: "Halaman utama situs resmi Xinet (xinet.id)",
          credit: "Tangkapan layar situs resmi Xinet" },
        { src: "/images/nexshop-situs-resmi.webp", alt: "Halaman utama situs resmi NexShop",
          caption: "Halaman utama NexShop sebagai platform transaksi produk digital",
          credit: "Tangkapan layar situs resmi NexShop" },
        { src: "/images/nexshop-portal-reseller.webp", alt: "Portal reseller NexShop",
          caption: "Halaman masuk portal reseller NexShop",
          credit: "Tangkapan layar portal reseller NexShop" }
    ]},
    { cocok: /nexshop/i, utama: 0, urutan: [
        { src: "/images/nexshop-situs-resmi.webp", alt: "Halaman utama situs resmi NexShop",
          caption: "Halaman utama situs resmi NexShop (nexshop.cloud)",
          credit: "Tangkapan layar situs resmi NexShop" },
        { src: "/images/xinet-situs-resmi.webp", alt: "Halaman utama situs resmi Xinet",
          caption: "Situs resmi Xinet, perusahaan induk NexShop",
          credit: "Tangkapan layar situs resmi Xinet" },
        { src: "/images/nexshop-portal-reseller.webp", alt: "Portal reseller NexShop",
          caption: "Halaman masuk portal reseller NexShop",
          credit: "Tangkapan layar portal reseller NexShop" }
    ]}
];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ PULIHKAN TANGKAPAN SITUS RESMI ═══\n`);

    const { data: semua } = await sb.from("news_articles")
        .select("id,title,content,image_url")
        .or("title.ilike.%Xinet%,title.ilike.%NexShop%")
        .order("id");

    console.log(`  berita Xinet/NexShop: ${(semua || []).length}\n`);

    let berhasil = 0;

    for (const b of semua || []) {
        const aturan = PASANG.find((p) => p.cocok.test(b.title)) || PASANG[1];
        const gambar = aturan.urutan;

        console.log(`  ── [${b.id}] ${b.title.slice(0, 54)}`);
        console.log(`     foto lama: ${(b.image_url || "(kosong)").slice(0, 60)}`);

        // Buang foto lama dari isi
        let htmlBaru = String(b.content || "")
            .replace(/<figure class="article-inline-image">[\s\S]*?<\/figure>/g, "");

        // Sisipkan tangkapan situs resmi ke dalam isi
        const paragraf = htmlBaru.split(/(?<=<\/p>)\s*/);
        const keluaran = [];
        let n = 0;
        const selang = Math.max(2, Math.floor(paragraf.length / (gambar.length + 1)));

        paragraf.forEach((p, i) => {
            keluaran.push(p);
            if (i > 0 && i % selang === 0 && n < gambar.length) {
                const f = gambar[n++];
                keluaran.push(
                    `<figure class="article-inline-image">` +
                    `<img src="${f.src}" alt="${f.alt}" loading="lazy">` +
                    `<figcaption>${f.caption} <em>Foto: ${f.credit}</em></figcaption>` +
                    `</figure>`
                );
            }
        });

        htmlBaru = keluaran.join("\n");

        // Pastikan minimal satu foto terpasang
        if (!/article-inline-image/.test(htmlBaru)) {
            const f = gambar[0];
            htmlBaru += `\n<figure class="article-inline-image">` +
                `<img src="${f.src}" alt="${f.alt}" loading="lazy">` +
                `<figcaption>${f.caption} <em>Foto: ${f.credit}</em></figcaption>` +
                `</figure>`;
        }

        const utama = gambar[0];
        const { error } = await sb.from("news_articles").update({
            content: htmlBaru,
            image_url: utama.src,
            image_alt: utama.alt,
            image_credit: utama.credit,
            image_source_url: null,
            updated_at: new Date().toISOString()
        }).eq("id", b.id);

        if (error) {
            console.log(`     ❌ ${error.message.slice(0, 50)}\n`);
        } else {
            berhasil++;
            console.log(`     ✅ ${utama.src}`);
            console.log(`        kredit: ${utama.credit}`);
            console.log(`        panjang: ${format.panjangTeks(htmlBaru)} karakter\n`);
        }
    }

    console.log(`  ═══ HASIL ═══`);
    console.log(`     dipulihkan: ${berhasil}\n`);
})().catch((e) => console.log("  ❌ " + e.message));
