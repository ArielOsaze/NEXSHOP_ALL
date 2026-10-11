/* NexShop News — data contoh untuk bagian portal yang belum punya backend.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 *  FILE INI SATU-SATUNYA TEMPAT DATA CONTOH. GANTI DI SINI SAJA.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 *  KENAPA FILE INI ADA
 *    Referensi portal berita yang dikirim user memuat bagian yang belum punya
 *    sumber data di NexShop: indeks pasar, jadwal webinar, laporan/riset, dan
 *    kolom opini pakar. Backend hanya menyediakan artikel (/api/news/articles).
 *    User memilih membangun semuanya sekarang dengan angka contoh, lalu
 *    menggantinya sendiri nanti.
 *
 *  CARA MENGGANTI
 *    - Ganti nilainya di bawah. Tidak perlu menyentuh HTML atau CSS.
 *    - Untuk menyembunyikan satu bagian: set `enabled: false` pada bagian itu.
 *      Bagian itu tidak akan dirender sama sekali (bukan kotak kosong).
 *    - Artikel, kategori, dan "terpopuler" TIDAK ada di sini karena datanya
 *      nyata dari database dan dihitung otomatis.
 *
 *  PENTING — SUPaya TIDAK MENYESATKAN PEMBACA
 *    Nilai contoh diberi tanda "contoh" di antarmuka, jadi pembaca tidak
 *    mengira itu data pasar sungguhan. Tanda itu hilang otomatis begitu Anda
 *    mengganti nilainya. Ini bukan hiasan: menampilkan angka pasar palsu tanpa
 *    penanda adalah cara tercepat kehilangan kepercayaan portal berita.
 */

window.NEXSHOP_NEWS_SAMPLE = {

    /* ── Ticker berita terkini ────────────────────────────────────────────
       Kalau dibiarkan kosong (null), ticker otomatis memakai judul artikel
       TERBARU dari database — jadi tetap berisi berita sungguhan, bukan
       tulisan contoh. */
    ticker: {
        enabled: true,
        label: "Terkini",
        headline: null,
        url: null
    },

    /* ── Strip indeks pasar ───────────────────────────────────────────────
       Nilai dan perubahan contoh. `trend` hanya "up" atau "down". */
    /* ── Indeks pasar ────────────────────────────────────────────────────
       TIDAK ADA LAGI ANGKA DI SINI.

       Sebelumnya bagian ini memuat angka karangan (IHSG 7.240,56 · USD/IDR
       16.250 · Emas 1.325.400 · Bitcoin 681.000.000) yang ditandai
       "contoh" di layar.

       Sekarang angkanya diambil NYATA dari penyedia data lewat
       /api/news/market-indices (lihat marketDataController.js):
         · USD/IDR        : Frankfurter -- data Bank Sentral Eropa
         · Bitcoin, Ethereum : CoinGecko
         · Emas, IHSG     : Yahoo Finance

       `enabled` tetap ada supaya bagian ini bisa dimatikan kalau perlu.
       `items` sengaja TIDAK diisi: kalau pengambilan gagal, strip-nya
       disembunyikan, bukan diisi angka karangan. */
    market: {
        enabled: true,
        sample: false,
        label: "Indeks terkini",
        items: []
    },

    /* ── Webinar ─────────────────────────────────────────────────────────
       `dateLabel` ditulis apa adanya supaya tidak salah format. */
    webinar: {
        enabled: false,
        sample: true,
        badge: "Webinar",
        title: "Peran Pelaku E-Commerce Indonesia 2025–2030",
        body: "Sesi 90 menit bersama praktisi pembayaran dan logistik. Bahas peta persaingan, biaya kanal, dan kesiapan operasional.",
        dateLabel: "Kamis, 12 Juni · 14.00 WIB",
        ctaLabel: "Daftar webinar",
        ctaUrl: "#"
    },

    /* ── Laporan / riset ─────────────────────────────────────────────────
       Angka contoh. `bars` dipakai untuk grafik batang sederhana; nilainya
       0-100 dan hanya untuk perbandingan visual, bukan satuan tertentu. */
    report: {
        enabled: false,
        sample: true,
        kicker: "Data & riset",
        title: "Lanskap Efisiensi Logistik E-Commerce Nasional 2024–2025",
        body: "Rangkuman volume pengiriman, biaya per paket, dan waktu antar. Disusun dari data mitra logistik yang bersedia membuka angkanya.",
        chartTitle: "Pertumbuhan volume pengiriman antar pulau",
        bars: [
            { label: "2020", value: 32 },
            { label: "2021", value: 45 },
            { label: "2022", value: 58 },
            { label: "2023", value: 71 },
            { label: "2024", value: 86 },
            { label: "2025", value: 100 }
        ],
        stats: [
            { value: "3,65 M", label: "paket per tahun", note: "contoh" },
            { value: "4,12%", label: "biaya per paket", note: "contoh" }
        ]
    },

    /* ── Kolom opini pakar ───────────────────────────────────────────────
       `photo` boleh dikosongkan; inisial akan dipakai sebagai gantinya. */
    opinion: {
        enabled: false,
        sample: true,
        items: [
            {
                title: "Jangan biarkan subsidi harga mendistorsi nilai produk UMKM lokal",
                excerpt: "Diskon yang dipakai terus-menerus bukan strategi, melainkan utang yang dibayar dengan margin.",
                author: "Prof. Rhenald Kasali",
                role: "Guru besar, Fakultas Ekonomi",
                photo: ""
            },
            {
                title: "Masa depan pembayaran digital bukan sekadar kecepatan, tapi kepercayaan",
                excerpt: "Kecepatan sudah jadi syarat. Yang membedakan penerbit berikutnya adalah seberapa cepat sengketa selesai.",
                author: "Doni Prima",
                role: "Praktisi sistem pembayaran",
                photo: ""
            },
            {
                title: "Logistik maritim Nusantara: memperjuangkan harga barang dari timur",
                excerpt: "Selama biaya antar pulau tidak turun, harga di Papua dan Maluku akan selalu kalah oleh biaya, bukan oleh permintaan.",
                author: "Dr. Sri Wahyuni",
                role: "Peneliti kebijakan logistik",
                photo: ""
            }
        ]
    },

    /* ── Langganan notifikasi berita ──────────────────────────────────────
       ARAHAN PEMILIK TOKO (verbatim):
         "sama tambahkan fitur langganan biar jdi kalo ada berita baru
          nexshop kirim notif"
         "notif berita dr atas gitu langsung dr web apa bisa"
         "jd notif di hp masuk dr web"

       Aktif. Dua jalan:
         1. Tombol "Aktifkan notifikasi" (Web Push) — notifikasi sistem
            muncul di HP pengunjung tiap ada berita baru.
         2. Formulir WhatsApp (cadangan) — endpoint /api/news/subscribe.
       Dikirim oleh jobs/newsNotifyPoller.js lewat services/newsNotifyService.js. */
    subscribe: {
        enabled: true,
        badge: "Langganan berita",
        title: "Dapat notifikasi tiap ada berita baru",
        body: "Pilih cara paling nyaman: notifikasi langsung di HP, atau pesan WhatsApp. Gratis, tanpa iklan, bisa berhenti kapan saja.",
        pushHint: "Sekali tekan, notifikasi muncul di layar HP kamu setiap ada berita baru — langsung dari web, tanpa aplikasi.",
        ctaLabel: "Langganan lewat WhatsApp",
        endpoint: null,
        note: "Notifikasi WhatsApp bisa dihentikan kapan saja dengan membalas STOP. Nomor hanya dipakai untuk berita."
    }
};
