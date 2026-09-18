-- ===========================================================
-- CARA MENJALANKAN (2 LANGKAH, SEKALI SAJA)
-- ===========================================================
--
-- 1. Buka Supabase -> project cauklmkpjwsdwqoazqlx -> SQL Editor
-- 2. Tempel SELURUH isi berkas ini, lalu klik Run.
--
-- Berkas ini menggabungkan migrasi 031 (buat tabel) dan 032 (data contoh),
-- supaya cukup sekali tempel. Keduanya AMAN dijalankan berulang.
--
-- Sesudah ini, panel "Promo Marketplace" di admin dashboard langsung bisa
-- dipakai, dan 3 promo contoh muncul dalam keadaan NONAKTIF supaya bisa
-- diperiksa dulu sebelum ditayangkan.
-- ===========================================================


-- ===========================================================
-- BAGIAN 1 — TABEL (dari 031_create_marketplace_promos.sql)
-- ===========================================================

CREATE TABLE IF NOT EXISTS public.marketplace_promos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    badge_text   TEXT,
    title        TEXT NOT NULL,
    description  TEXT,
    promo_code   TEXT,
    cta_text     TEXT,
    cta_link     TEXT,
    terms        TEXT,

    accent       TEXT NOT NULL DEFAULT 'primary',

    starts_at    TIMESTAMPTZ,
    ends_at      TIMESTAMPTZ,

    is_active    BOOLEAN NOT NULL DEFAULT true,
    sort_order   INTEGER NOT NULL DEFAULT 0,

    max_claims    INTEGER,
    claimed_count INTEGER NOT NULL DEFAULT 0,

    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT marketplace_promos_title_len CHECK (char_length(title) <= 70),
    CONSTRAINT marketplace_promos_badge_len CHECK (badge_text IS NULL OR char_length(badge_text) <= 24),
    CONSTRAINT marketplace_promos_desc_len  CHECK (description IS NULL OR char_length(description) <= 220),
    CONSTRAINT marketplace_promos_terms_len CHECK (terms IS NULL OR char_length(terms) <= 160),
    CONSTRAINT marketplace_promos_code_len  CHECK (promo_code IS NULL OR char_length(promo_code) <= 40),
    CONSTRAINT marketplace_promos_window    CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at),
    CONSTRAINT marketplace_promos_claims    CHECK (
        claimed_count >= 0
        AND (max_claims IS NULL OR (max_claims > 0 AND claimed_count <= max_claims))
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_marketplace_promos_code_unique
    ON public.marketplace_promos (upper(promo_code))
    WHERE promo_code IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_marketplace_promos_live
    ON public.marketplace_promos (is_active, sort_order)
    WHERE is_active = true;

CREATE OR REPLACE FUNCTION public.touch_marketplace_promos_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_marketplace_promos_touch ON public.marketplace_promos;
CREATE TRIGGER trg_marketplace_promos_touch
    BEFORE UPDATE ON public.marketplace_promos
    FOR EACH ROW
    EXECUTE FUNCTION public.touch_marketplace_promos_updated_at();


-- ===========================================================
-- BAGIAN 2 — DATA CONTOH (dari 032_seed_marketplace_promos.sql)
--
-- Kode promo di bawah diambil dari `promo_codes` yang SUDAH ADA di database
-- (DISC10% dan NEXSHOPNEWUSER10) — bukan karangan. Semuanya NONAKTIF dulu.
-- ===========================================================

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


-- ===========================================================
-- LAPORAN — tampil di tab Results supaya terlihat hasilnya
-- ===========================================================
SELECT
    title,
    badge_text,
    promo_code,
    accent,
    is_active,
    sort_order
FROM public.marketplace_promos
ORDER BY sort_order;
