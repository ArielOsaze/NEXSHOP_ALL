-- Migration 035: mode test order khusus pemilik + jejak audit ber-hash-chain.
--
-- LATAR BELAKANG
-- Pemilik toko perlu menguji alur checkout & finalisasi tanpa mengotori
-- data operasional: tanpa memanggil iPaymu, tanpa notifikasi ke siapapun,
-- tidak masuk statistik/laporan/leaderboard/rating, dan tidak muncul di
-- halaman publik. TAPI aksinya tetap harus tercatat — justru karena test
-- order sengaja tidak muncul di daftar operasional, jejaknya harus paling
-- kuat, bukan paling lemah.
--
-- DESAIN
-- 1. `orders.order_mode` menandai 'live' (default) atau 'test'. Baris
--    existing otomatis 'live', jadi perilaku checkout lama tidak berubah.
-- 2. `order_test_audit_logs` menyimpan satu baris per aksi atas test order.
--    Tiap baris mengikat dirinya ke baris sebelumnya lewat `prev_hash`, dan
--    `entry_hash` = SHA-256 dari isi baris + prev_hash (lihat
--    utils/orderTestAudit.js). Mengubah/menghapus/menukar urutan baris
--    memutus rantai dan terlihat lewat endpoint verify.
--
-- CATATAN TIPE (mengikuti pola migration 030): `public.users.id` bertipe
-- BIGINT, jadi kolom aktor memakai BIGINT, bukan UUID.
--
-- Migration ini idempotent; aman dijalankan ulang di Supabase SQL Editor.
--
-- SEBELUM DIPAKAI: isi env NEXSHOP_OWNER_EMAILS (daftar email pemilik,
-- dipisah koma). Selama env itu kosong, fitur test order mati total.

-- ===========================================================
-- 1. KOLOM order_mode DI TABEL orders
-- ===========================================================
ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS order_mode TEXT NOT NULL DEFAULT 'live';

-- Hanya 'live' dan 'test' yang sah. Constraint ditambah terpisah supaya
-- aman dijalankan ulang (ADD CONSTRAINT tidak punya IF NOT EXISTS).
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'orders_order_mode_check'
    ) THEN
        ALTER TABLE public.orders
            ADD CONSTRAINT orders_order_mode_check CHECK (order_mode IN ('live', 'test'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_orders_order_mode_created
    ON public.orders (order_mode, created_at DESC);

COMMENT ON COLUMN public.orders.order_mode IS
    'live = transaksi nyata; test = pesanan uji pemilik (tanpa iPaymu, tanpa notifikasi, di luar laporan). Default live.';

-- ===========================================================
-- 2. JEJAK AUDIT TEST ORDER (hash chain)
-- ===========================================================
CREATE TABLE IF NOT EXISTS public.order_test_audit_logs (
    id BIGSERIAL PRIMARY KEY,
    order_id TEXT NOT NULL,
    action TEXT NOT NULL,
    actor_user_id BIGINT,
    actor_email TEXT,
    occurred_at TEXT NOT NULL,
    detail JSONB NOT NULL DEFAULT '{}'::jsonb,
    prev_hash TEXT NOT NULL,
    entry_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_test_audit_order
    ON public.order_test_audit_logs (order_id, id);

CREATE INDEX IF NOT EXISTS idx_order_test_audit_created
    ON public.order_test_audit_logs (created_at DESC);

COMMENT ON TABLE public.order_test_audit_logs IS
    'Jejak audit test order ber-hash-chain. Tiap baris mengikat ke entry_hash baris sebelumnya; perubahan/penghapusan memutus rantai (verifikasi di GET /api/orders/admin/test/audit).';
COMMENT ON COLUMN public.order_test_audit_logs.occurred_at IS
    'Timestamp ISO yang ditulis aplikasi (bukan created_at database) supaya hash bisa dihitung ulang persis sama.';
COMMENT ON COLUMN public.order_test_audit_logs.prev_hash IS
    'entry_hash baris sebelumnya untuk order yang sama; GENESIS untuk baris pertama.';

-- Tabel audit hanya diakses backend dengan service key: aktifkan RLS tanpa
-- policy publik (service role tetap melewatinya).
ALTER TABLE public.order_test_audit_logs ENABLE ROW LEVEL SECURITY;
