-- Migration 036: mode test order untuk jalur TOPUP (topup_orders).
--
-- LATAR BELAKANG
-- NexShop punya DUA jalur checkout terpisah:
--   1. `orders`        — produk toko biasa (migration 035 sudah menangani)
--   2. `topup_orders`  — topup game / pulsa / e-wallet / PLN (migrasi ini)
--
-- Jalur topup sebelumnya TIDAK punya konsep test order sama sekali, sehingga
-- pesanan uji ikut mengirim notifikasi Telegram + WhatsApp ke admin, ikut
-- masuk statistik, dan ikut tercampur di daftar operasional. Migrasi ini
-- menambahkan penanda mode supaya jalur topup bisa senyap seperti jalur order.
--
-- Catatan: `supplier_sku` dkk. TIDAK disentuh di sini — kolom itu milik
-- pekerjaan filter region yang sudah di-rollback.

-- ===========================================================
-- 1. KOLOM order_mode DI TABEL topup_orders
-- ===========================================================
ALTER TABLE public.topup_orders
    ADD COLUMN IF NOT EXISTS order_mode TEXT NOT NULL DEFAULT 'live';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'topup_orders_order_mode_check'
    ) THEN
        ALTER TABLE public.topup_orders
            ADD CONSTRAINT topup_orders_order_mode_check CHECK (order_mode IN ('live', 'test'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_topup_orders_order_mode_created
    ON public.topup_orders (order_mode, created_at DESC);

COMMENT ON COLUMN public.topup_orders.order_mode IS
    'live = transaksi nyata; test = pesanan uji pemilik (tanpa gateway, tanpa notifikasi, di luar laporan). Default live.';
