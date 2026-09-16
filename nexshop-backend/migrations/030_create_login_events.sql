-- Migration 030: login activity log + short-lived security action tokens.
--
-- Tujuan:
-- 1. `login_events` menyimpan METADATA LOGIN LENGKAP (IP mentah, ISP, ASN,
--    organisasi, koordinat, user agent, dsb) untuk audit internal. Data ini
--    TIDAK pernah dikirim utuh ke WhatsApp — notifikasi hanya memakai versi
--    ringkas.
-- 2. `security_action_tokens` menyimpan token aksi keamanan berumur pendek
--    (hash saja) supaya tautan di WhatsApp cukup berbentuk
--    https://nexshop.cloud/security/<id-pendek> dan token mentah tidak
--    pernah muncul di pesan/log.
--

-- CATATAN TIPE (diukur langsung pada database produksi, bukan asumsi):
--   `public.users.id` bertipe BIGINT, bukan UUID. Sampel: 6, 12, 27.
--   INSERT dengan user_id = 27 diterima; INSERT dengan string UUID ditolak
--   Postgres dengan 22P02 "invalid input syntax for type bigint".
--   Versi awal migrasi ini menulis `user_id UUID REFERENCES public.users(id)`,
--   dan itu TIDAK PERNAH BISA JALAN: Postgres menolak foreign key antara tipe
--   yang tidak kompatibel (uuid vs bigint). Tabel yang ada sekarang karena itu
--   dibuat di luar migrasi ini. Tipe di bawah sudah disesuaikan dengan skema
--   sebenarnya supaya migrasi ini benar-benar bisa dijalankan di database baru.

-- Migration ini idempotent; aman dijalankan ulang di Supabase SQL Editor.

-- ===========================================================
-- 1. LOGIN EVENTS (audit internal)
-- ===========================================================
CREATE TABLE IF NOT EXISTS public.login_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id BIGINT REFERENCES public.users(id) ON DELETE SET NULL,
    email TEXT,
    role TEXT,
    login_context TEXT NOT NULL DEFAULT 'user',
    auth_method TEXT NOT NULL DEFAULT 'password',
    status TEXT NOT NULL DEFAULT 'success',
    ip TEXT,
    ip_masked TEXT,
    user_agent TEXT,
    browser TEXT,
    os TEXT,
    device_type TEXT,
    city TEXT,
    region TEXT,
    country TEXT,
    country_code TEXT,
    postal TEXT,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    timezone TEXT,
    isp TEXT,
    organization TEXT,
    asn TEXT,
    network_domain TEXT,
    location_source TEXT,
    device_fingerprint TEXT,
    session_id TEXT,
    is_new_device BOOLEAN NOT NULL DEFAULT FALSE,
    is_new_location BOOLEAN NOT NULL DEFAULT FALSE,
    risk_level TEXT NOT NULL DEFAULT 'normal',
    notification_sent BOOLEAN NOT NULL DEFAULT FALSE,
    notification_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_login_events_user_created
    ON public.login_events (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_login_events_created
    ON public.login_events (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_login_events_fingerprint
    ON public.login_events (user_id, device_fingerprint)
    WHERE device_fingerprint IS NOT NULL;

COMMENT ON TABLE public.login_events IS
    'Audit log login NexShop. Menyimpan metadata lengkap (IP mentah, ISP, ASN, koordinat). Hanya versi ringkas yang dikirim ke WhatsApp.';
COMMENT ON COLUMN public.login_events.ip_masked IS
    'Versi bertopeng dari kolom ip (mis. 182.9.2.xxx) yang aman ditampilkan di notifikasi.';
COMMENT ON COLUMN public.login_events.notification_sent IS
    'TRUE bila notifikasi WhatsApp keamanan benar-benar dikirim untuk event ini.';

-- ===========================================================
-- 2. SECURITY ACTION TOKENS (tautan aman di WhatsApp)
-- ===========================================================
CREATE TABLE IF NOT EXISTS public.security_action_tokens (
    id TEXT PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    login_event_id UUID REFERENCES public.login_events(id) ON DELETE SET NULL,
    token_hash TEXT NOT NULL,
    purpose TEXT NOT NULL DEFAULT 'secure_account',
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_security_action_tokens_expiry
    ON public.security_action_tokens (expires_at);

COMMENT ON TABLE public.security_action_tokens IS
    'Token aksi keamanan sekali pakai berumur pendek (mis. amankan akun dari tautan WhatsApp). Token mentah tidak pernah disimpan.';
COMMENT ON COLUMN public.security_action_tokens.token_hash IS
    'SHA-256 dari token mentah yang dikirim lewat tautan WhatsApp.';
COMMENT ON COLUMN public.security_action_tokens.consumed_at IS
    'Diisi saat token dipakai; token dengan consumed_at tidak boleh dipakai ulang.';

-- RLS: tabel audit hanya diakses backend dengan service key, jadi aktifkan RLS
-- tanpa policy publik (service role tetap melewatinya).
ALTER TABLE public.login_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_action_tokens ENABLE ROW LEVEL SECURITY;
