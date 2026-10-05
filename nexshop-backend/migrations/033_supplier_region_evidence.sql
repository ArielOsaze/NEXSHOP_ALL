-- Preserve exact-SKU region evidence from the current supplier catalog.
-- These columns remain NULL for legacy rows until an explicit reviewed backfill.
ALTER TABLE public.topup_products ADD COLUMN IF NOT EXISTS supplier_sku text;
ALTER TABLE public.topup_products ADD COLUMN IF NOT EXISTS supplier_description text;
ALTER TABLE public.topup_products ADD COLUMN IF NOT EXISTS supplier_region_checked_at timestamptz;
COMMENT ON COLUMN public.topup_products.supplier_description IS 'Original TokoVoucher deskripsi for the exact supplier_sku; never substitute storefront descriptions.';
