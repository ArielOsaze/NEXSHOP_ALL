-- ===========================================================
-- DATA CONTOH PROMO MARKETPLACE
-- ===========================================================
--
-- STATUS: SEMUA NONAKTIF (is_active = false)
--
--   Sesuai permintaan: isi contohnya dulu, tapi jangan langsung tayang,
--   supaya tampilannya bisa diperiksa lebih dulu di dashboard. Untuk
--   menayangkan, buka panel "Promo Marketplace" di admin dashboard dan
--   nyalakan tombol "Tayangkan promo ini" pada promo yang diinginkan.
--
-- DARI MANA ISINYA
--   Kode promo di bawah diambil dari `promo_codes` yang SUDAH ADA di
--   database (DISC10% dan NEXSHOPNEWUSER10), bukan karangan. Deskripsi dan
--   syaratnya disesuaikan dengan produk yang benar-benar dijual NexShop:
--   pulsa, paket data, token PLN, tagihan, dan voucher game.
--
--   Tidak ada angka yang dibuat-buat. Kalau teksnya menyebut diskon 10%,
--   itu memang nilai DISC10% di database.
--
-- AMAN DIJALANKAN BERULANG
--   Memakai WHERE NOT EXISTS pada kode promo, jadi menjalankan berkas ini
--   dua kali tidak menghasilkan baris kembar. Kode promo juga punya UNIQUE
--   index di migrasi 031, jadi percobaan ganda akan ditolak database.

-- Pastikan migrasi 031 sudah dijalankan lebih dulu.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'marketplace_promos'
    ) THEN
        RAISE EXCEPTION 'Tabel marketplace_promos belum ada. Jalankan 031_create_marketplace_promos.sql dulu.';
    END IF;
END $$;

-- ── 1. Diskon 10% (kode nyata: DISC10%) ───────────────────────────────────
INSERT INTO public.marketplace_promos
    (badge_text, title, description, promo_code, cta_text, cta_link, terms, accent, is_active, sort_order)
SELECT
    'Diskon 10%',
    'Potongan 10% untuk semua transaksi',
    'Berlaku untuk pulsa, paket data, token PLN, dan voucher game. Masukkan kode saat checkout.',
    'DISC10%',
    'Mulai Belanja',
    '/marketplace',
    'Berlaku untuk semua produk. Tidak berlaku kelipatan.',
    'primary',
    false,
    10
WHERE NOT EXISTS (
    SELECT 1 FROM public.marketplace_promos WHERE upper(promo_code) = 'DISC10%'
);

-- ── 2. Pengguna baru (kode nyata: NEXSHOPNEWUSER10) ───────────────────────
INSERT INTO public.marketplace_promos
    (badge_text, title, description, promo_code, cta_text, cta_link, terms, accent, is_active, sort_order)
SELECT
    'Pengguna Baru',
    'Diskon 10% untuk transaksi pertama',
    'Khusus akun yang baru mendaftar. Pakai kode ini di checkout pertama kamu.',
    'NEXSHOPNEWUSER10',
    'Klaim Sekarang',
    '/marketplace',
    'Hanya untuk 1 transaksi pertama per akun.',
    'emerald',
    false,
    20
WHERE NOT EXISTS (
    SELECT 1 FROM public.marketplace_promos WHERE upper(promo_code) = 'NEXSHOPNEWUSER10'
);

-- ── 3. Tanpa kode — contoh promo otomatis ─────────────────────────────────
--    Contoh kartu yang TIDAK punya kode. Ini memperlihatkan bahwa kartu promo
--    tetap berguna tanpa kode (mis. mengumumkan program, bukan diskon kode).
INSERT INTO public.marketplace_promos
    (badge_text, title, description, promo_code, cta_text, cta_link, terms, accent, is_active, sort_order)
SELECT
    'Program Reseller',
    'Harga khusus untuk reseller',
    'Reseller yang sudah disetujui otomatis dapat harga lebih murah di setiap produk, tanpa kode promo.',
    NULL,
    'Lihat Ketentuan',
    '/reseller',
    'Berlaku setelah pendaftaran reseller disetujui admin.',
    'amber',
    false,
    30
WHERE NOT EXISTS (
    SELECT 1 FROM public.marketplace_promos WHERE title = 'Harga khusus untuk reseller'
);

-- ── Laporan ───────────────────────────────────────────────────────────────
-- Sengaja menampilkan hasilnya supaya operator tahu apa yang barusan terjadi,
-- tanpa harus membuka tabelnya.
DO $$
DECLARE
    total INTEGER;
    aktif INTEGER;
BEGIN
    SELECT COUNT(*) INTO total FROM public.marketplace_promos;
    SELECT COUNT(*) INTO aktif FROM public.marketplace_promos WHERE is_active = true;
    RAISE NOTICE 'Promo marketplace: % baris total, % aktif.', total, aktif;
    RAISE NOTICE 'Semua contoh dibuat NONAKTIF. Nyalakan lewat panel Promo Marketplace di admin dashboard.';
END $$;
