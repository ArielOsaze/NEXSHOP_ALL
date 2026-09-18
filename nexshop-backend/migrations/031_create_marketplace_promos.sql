-- ===========================================================
-- PROMO MARKETPLACE (terpisah dari banner topup)
-- ===========================================================
--
-- KENAPA TABEL BARU
--   `promo_slides` yang sudah ada adalah BANNER TOPUP: isinya gambar
--   (image_url, mobile_image_url, full_image) plus judul/deskripsi. Itu
--   dipakai untuk carousel di halaman topup, dan admin mengisinya lewat
--   panel "Promo" di dashboard.
--
--   Marketplace butuh hal yang BERBEDA: promo berstruktur — ada badge,
--   kode promo, masa tayang, syarat, dan warna aksen — yang tampil sebagai
--   kartu di sidebar marketplace. Menaruhnya di `promo_slides` akan
--   memaksa banner topup dan kartu marketplace berbagi kolom yang sama,
--   padahal bentuk datanya tidak sama. Karena itu tabelnya dipisah.
--
--   Tabel ini TIDAK menyentuh `promo_slides` maupun `promo_codes`.
--
-- HUBUNGAN KE promo_codes
--   Kolom `promo_code` menyimpan KODE (teks), bukan foreign key. Alasannya:
--   promo marketplace boleh menampilkan kode yang diketik manual di kasir
--   (mis. kode dari kampanye cetak) dan boleh juga mengosongkan kodenya
--   untuk promo yang otomatis (potongan reseller). Foreign key akan
--   memaksa setiap kartu punya baris di `promo_codes`, dan itu terlalu
--   mengikat. Kode tetap divalidasi terpisah saat checkout.
--
-- URUTAN TAMPIL
--   `sort_order` menaik, lalu yang paling baru. Sama seperti promo_slides,
--   supaya admin tidak perlu mempelajari aturan baru.

CREATE TABLE IF NOT EXISTS public.marketplace_promos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Isi kartu
    badge_text   TEXT,
    title        TEXT NOT NULL,
    description  TEXT,
    promo_code   TEXT,
    cta_text     TEXT,
    cta_link     TEXT,
    terms        TEXT,

    -- Warna aksen kartu. Nilai yang dikenal: primary | amber | violet | emerald | rose.
    -- Disimpan sebagai teks bebas supaya admin bisa menambah warna baru lewat
    -- CSS tanpa migrasi; frontend memetakan yang tidak dikenal ke `primary`.
    accent       TEXT NOT NULL DEFAULT 'primary',

    -- Jadwal tayang. Keduanya opsional:
    --   starts_at NULL = langsung tayang
    --   ends_at   NULL = tidak pernah berakhir
    starts_at    TIMESTAMPTZ,
    ends_at      TIMESTAMPTZ,

    -- Pengaturan tampil
    is_active    BOOLEAN NOT NULL DEFAULT true,
    sort_order   INTEGER NOT NULL DEFAULT 0,

    -- Kuota klaim. NULL = tanpa batas. `claimed_count` dinaikkan terpisah
    -- saat promo benar-benar dipakai, jadi tidak pernah dihitung ulang dari
    -- tabel order (mahal) dan tidak bisa turun sendiri.
    max_claims    INTEGER,
    claimed_count INTEGER NOT NULL DEFAULT 0,

    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Batas panjang: kartu promo di sidebar sempit. Tanpa batas ini, judul
    -- sepanjang paragraf akan merusak tata letak dan baru ketahuan di layar.
    CONSTRAINT marketplace_promos_title_len      CHECK (char_length(title) <= 70),
    CONSTRAINT marketplace_promos_badge_len      CHECK (badge_text IS NULL OR char_length(badge_text) <= 24),
    CONSTRAINT marketplace_promos_desc_len       CHECK (description IS NULL OR char_length(description) <= 220),
    CONSTRAINT marketplace_promos_terms_len      CHECK (terms IS NULL OR char_length(terms) <= 160),
    CONSTRAINT marketplace_promos_code_len       CHECK (promo_code IS NULL OR char_length(promo_code) <= 40),

    -- Masa tayang tidak boleh terbalik.
    CONSTRAINT marketplace_promos_window          CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at),

    -- Kuota tidak boleh negatif, dan tidak boleh melebihi batasnya.
    CONSTRAINT marketplace_promos_claims          CHECK (
        claimed_count >= 0
        AND (max_claims IS NULL OR (max_claims > 0 AND claimed_count <= max_claims))
    )
);

-- Hanya satu baris per kode promo, supaya dua kartu tidak menjanjikan kode
-- yang sama dengan syarat berbeda.
CREATE UNIQUE INDEX IF NOT EXISTS idx_marketplace_promos_code_unique
    ON public.marketplace_promos (upper(promo_code))
    WHERE promo_code IS NOT NULL;

-- Query yang dilayani endpoint publik: aktif + dalam masa tayang + urut.
CREATE INDEX IF NOT EXISTS idx_marketplace_promos_live
    ON public.marketplace_promos (is_active, sort_order)
    WHERE is_active = true;

COMMENT ON TABLE public.marketplace_promos IS
    'Kartu promo untuk sidebar Marketplace. Terpisah dari promo_slides (banner topup) dan promo_codes (diskon checkout).';
COMMENT ON COLUMN public.marketplace_promos.accent IS
    'Nama warna aksen kartu: primary | amber | violet | emerald | rose. Nilai tak dikenal jatuh ke primary.';
COMMENT ON COLUMN public.marketplace_promos.promo_code IS
    'Kode promo yang ditampilkan di kartu. Sengaja TEXT, bukan FK ke promo_codes, supaya promo otomatis (tanpa kode) juga bisa tampil.';
COMMENT ON COLUMN public.marketplace_promos.claimed_count IS
    'Jumlah klaim. Dinaikkan saat promo dipakai, bukan dihitung ulang dari tabel order.';

-- ===========================================================
-- updated_at otomatis
-- ===========================================================
-- Tanpa ini, `updated_at` akan tetap berisi waktu pembuatan selamanya, dan
-- admin yang mengubah promo tidak akan melihat jejaknya.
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
