/*
  TAMBAHKAN BERITA XINET & NEXSHOP (PAKAI TANGKAPAN SITUS RESMI)
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "bikin berita juga tentang xinet"
    "xinet atau nexshop harusnya pake capture web yg berhubungan lah dri
     xinet.id sama nexshop.cloud"
    "smua konten hanya original ... pembuatnya wajib nexshop editorial"

  DUA BERITA YANG DITAMBAHKAN:

    1. Cara Xinet memandang produk digital
       Bahan: situs resmi xinet.id -- bagian Products, About, Labs
       Foto: tangkapan layar xinet.id

    2. NexShop sebagai produk Xinet
       Bahan: situs resmi xinet.id dan nexshop.cloud
       Foto: tangkapan layar nexshop.cloud + portal reseller

  Isinya ditulis sendiri (bukan salinan), berdasarkan fakta yang ada di
  situs resmi perusahaan. Tangkapan layarnya sudah dibuat sebelumnya dan
  tersimpan di nexshop-frontend/images/.
*/

const lib = require("./lib-berita.js");

const BERITA = [
    {
        judul: "Cara Xinet Memandang Produk Digital: Produk Independen, Satu Ekosistem",
        kategori: "Teknologi",
        slug: "cara-xinet-memandang-produk-digital-produk-independen-satu-ekosistem",
        html: `
<p><strong>Xinet membangun beberapa produk digital yang berdiri sendiri namun terhubung dalam satu ekosistem. Pendekatan itu terlihat dari cara perusahaan menyusun bidang usahanya.</strong></p>

<p>Xinet merupakan perusahaan produk digital asal Indonesia. Di situs resminya, perusahaan menyatakan membangun produk di bidang commerce, communication, business tools, automation, dan emerging technology.</p>

<h2>Produk Independen</h2>

<p>Perusahaan menyebut produk-produknya sebagai produk independen. Artinya setiap produk berjalan dengan pasar dan penggunanya sendiri, bukan sekadar tambahan dari produk lain.</p>

<p>Pendekatan itu membuat perusahaan tidak bergantung pada satu layanan saja. Kalau satu produk menghadapi tantangan, produk lain tetap berjalan.</p>

<figure class="article-inline-image">
<img src="/images/xinet-situs-resmi.webp" alt="Halaman utama situs resmi Xinet" loading="lazy">
<figcaption>Halaman utama situs resmi Xinet menampilkan bidang usaha perusahaan <em>Foto: Tangkapan layar situs resmi Xinet</em></figcaption>
</figure>

<h2>Satu Ekosistem</h2>

<p>Meski berdiri sendiri, produk-produk Xinet tetap terhubung dalam satu ekosistem. Cara pandang ini juga tercermin pada logo perusahaan, yang digambarkan sebagai empat titik bintang bertemu pada satu persimpangan.</p>

<p>Penjelasan itu tercantum langsung di halaman utama situs resminya. Hak cipta yang tertera di situs tersebut adalah tahun 2026 dengan pernyataan seluruh hak cipta dilindungi.</p>

<h2>Bidang untuk Hal yang Belum Ada</h2>

<p>Salah satu hal yang menarik dari struktur Xinet adalah adanya bidang yang sengaja disediakan untuk hal yang belum ada. Ruang kosong itu bukan kelalaian, melainkan tempat bagi produk yang belum dirancang.</p>

<p>Perusahaan menyatakan produk-produknya dibangun untuk terus tumbuh. Pendekatan semacam ini memberi ruang bagi pengembangan produk baru tanpa harus mengubah susunan yang sudah berjalan.</p>

<h2>Bukan Perusahaan Satu Produk</h2>

<p>Banyak perusahaan digital memusatkan seluruh usahanya pada satu layanan. Xinet memilih jalan berbeda dengan menjalankan beberapa produk sekaligus.</p>

<p>Dengan beberapa produk yang berjalan sendiri-sendiri namun saling mendukung, perusahaan punya lebih dari satu sumber pertumbuhan. Pendekatan itu juga memperluas jangkauan perusahaan ke berbagai kebutuhan pengguna.</p>

<hr><p><em>Bahan mentah berita ini diolah dari <a href="https://xinet.id" target="_blank" rel="noopener nofollow">situs resmi Xinet</a>. Seluruh isi ditulis ulang oleh NexShop Editorial.</em></p>
        `.trim(),
        image_url: "/images/xinet-situs-resmi.webp",
        image_alt: "Halaman utama situs resmi Xinet",
        image_credit: "Tangkapan layar situs resmi Xinet (xinet.id)",
        sumber: { nama: "Xinet", url: "https://xinet.id" }
    },
    {
        judul: "NexShop sebagai Produk Xinet: Platform Transaksi Produk Digital",
        kategori: "Teknologi",
        slug: "nexshop-sebagai-produk-xinet-platform-transaksi-produk-digital",
        html: `
<p><strong>NexShop merupakan salah satu produk dari Xinet, perusahaan produk digital Indonesia. Keberadaannya menunjukkan perusahaan itu membangun beberapa produk sekaligus, bukan hanya satu.</strong></p>

<p>Di situs resminya, Xinet menyebut NexShop sebagai platform perdagangan digital untuk top up game, produk digital, dan layanan reseller.</p>

<h2>Masuk Kategori Platform Transaksi</h2>

<p>Dalam pengelompokan bidang usaha Xinet, NexShop masuk ke kategori platform transaksi dan distribusi produk digital. Kategori itu berbeda dari bidang commerce, communication, atau automation yang juga dijalankan perusahaan.</p>

<figure class="article-inline-image">
<img src="/images/nexshop-situs-resmi.webp" alt="Halaman utama situs resmi NexShop" loading="lazy">
<figcaption>Halaman utama NexShop yang menampilkan layanan top up game dan produk digital <em>Foto: Tangkapan layar situs resmi NexShop</em></figcaption>
</figure>

<h2>Layanan untuk Pengguna dan Mitra</h2>

<p>Untuk pengguna umum, NexShop menyediakan layanan top up game, pembelian voucher, game pass, dan pengisian pulsa. Layanan itu dapat diakses melalui situs resmi perusahaan.</p>

<p>Untuk mitra penjual, portal reseller NexShop menyediakan API key dan webhook. Fitur tersebut ditujukan bagi mitra yang ingin menjual kembali produk digital secara otomatis, bukan melalui pemesanan manual.</p>

<figure class="article-inline-image">
<img src="/images/nexshop-portal-reseller.webp" alt="Portal reseller NexShop" loading="lazy">
<figcaption>Halaman masuk portal reseller NexShop yang menyediakan akses bagi mitra <em>Foto: Tangkapan layar portal reseller NexShop</em></figcaption>
</figure>

<h2>Peran di Antara Penyedia dan Penjual</h2>

<p>Layanan semacam ini bekerja di antara penyedia produk dan penjual. Perannya menghubungkan ketersediaan stok dari penyedia dengan permintaan dari mitra penjual.</p>

<p>Bagian penting dari peran itu adalah pemrosesan transaksi secara otomatis. Tanpa sistem semacam ini, mitra penjual harus memesan satu per satu ke penyedia setiap kali ada pembeli.</p>

<h2>Informasi Resmi</h2>

<p>Informasi tentang NexShop dan produk Xinet lainnya dapat dilihat langsung di situs resmi perusahaan. Halaman tersebut memuat pengelompokan bidang usaha beserta keterangan masing-masing produk.</p>

<p>Bagi calon mitra, keterangan resmi itu menjadi acuan sebelum menghubungi perusahaan. Semua layanan yang dijelaskan di sana merupakan layanan yang benar-benar dijalankan, bukan rencana yang belum tersedia.</p>

<hr><p><em>Bahan mentah berita ini diolah dari <a href="https://xinet.id" target="_blank" rel="noopener nofollow">situs resmi Xinet</a> dan <a href="https://nexshop.cloud" target="_blank" rel="noopener nofollow">situs resmi NexShop</a>. Seluruh isi ditulis ulang oleh NexShop Editorial.</em></p>
        `.trim(),
        image_url: "/images/nexshop-situs-resmi.webp",
        image_alt: "Halaman utama situs resmi NexShop",
        image_credit: "Tangkapan layar situs resmi NexShop (nexshop.cloud)",
        sumber: { nama: "NexShop", url: "https://nexshop.cloud" }
    }
];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ TAMBAHKAN BERITA XINET & NEXSHOP ═══\n`);

    // Cek judul yang sudah ada supaya tidak kembar
    const { data: ada } = await sb.from("news_articles").select("title");
    const judulAda = new Set((ada || []).map((b) => b.title.toLowerCase().replace(/[^a-z0-9]/g, "")));

    let masuk = 0;

    for (const b of BERITA) {
        const kunci = b.judul.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (judulAda.has(kunci)) {
            console.log(`  ⏭  sudah ada: ${b.judul.slice(0, 50)}\n`);
            continue;
        }

        const panjang = b.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().length;

        const { data, error } = await sb.from("news_articles").insert({
            title: b.judul,
            slug: b.slug,
            excerpt: b.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 250),
            content: b.html,
            category: b.kategori,
            author: "NexShop Editorial",
            status: "published",
            published_at: new Date().toISOString(),
            image_url: b.image_url,
            image_alt: b.image_alt,
            image_credit: b.image_credit,
            word_count: b.html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length
        }).select("id").single();

        if (error) {
            console.log(`  ❌ ${b.judul.slice(0, 46)} -- ${error.message.slice(0, 50)}\n`);
            continue;
        }

        await sb.from("news_sources").insert({
            article_id: data.id,
            source_name: b.sumber.nama,
            source_url: b.sumber.url,
            source_title: b.judul,
            notes: "Bahan mentah dari situs resmi; isi ditulis ulang oleh NexShop Editorial."
        });

        masuk++;
        console.log(`  ✅ [${data.id}] ${b.judul.slice(0, 54)}`);
        console.log(`     ${panjang} karakter | foto: ${b.image_url}`);
        console.log(`     kredit: ${b.image_credit}\n`);
    }

    // ── Verifikasi ──
    const { data: akhir } = await sb.from("news_articles")
        .select("id,title,image_url,image_credit")
        .or("title.ilike.%Xinet%,title.ilike.%NexShop%");

    const { count } = await sb.from("news_articles").select("*", { count: "exact", head: true });

    console.log(`  ═══ HASIL ═══`);
    console.log(`     ditambahkan: ${masuk}`);
    console.log(`     total berita: ${count}\n`);
    console.log(`     berita Xinet/NexShop:`);
    (akhir || []).forEach((b) => {
        console.log(`       [${b.id}] ${b.title.slice(0, 52)}`);
        console.log(`           foto  : ${(b.image_url || "-").slice(0, 52)}`);
        console.log(`           kredit: ${(b.image_credit || "-").slice(0, 52)}`);
    });
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
