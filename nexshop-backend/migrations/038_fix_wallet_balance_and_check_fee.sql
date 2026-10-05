-- ============================================================================
-- 038 — PERBAIKAN SISTEM SALDO + BIAYA CEK NICKNAME
-- ============================================================================
--
-- MIGRASI INI MEMPERBAIKI DUA BUG PRODUKSI YANG MEMBUAT SELURUH SISTEM
-- SALDO TIDAK BISA DIPAKAI SAMA SEKALI.
--
-- BUG 1 — KOLOM users.balance TIDAK PERNAH ADA
-- --------------------------------------------
-- Fungsi credit_wallet_atomic / debit_wallet_atomic (dibuat di migrasi 011)
-- dan services/walletService.js:394 sama-sama menulis ke users.balance
-- dengan komentar "backward compatibility". TAPI TIDAK ADA satu pun migrasi
-- yang MEMBUAT kolom itu.
--
-- Akibatnya SETIAP operasi saldo gagal dengan:
--     column "balance" of relation "users" does not exist  (kode 42703)
--
-- Ini berarti: topup saldo gagal, pembelian pakai saldo gagal, refund
-- gagal. Itulah sebabnya semua dompet reseller bersaldo Rp0 — bukan
-- karena mereka belum topup, tapi karena topup mereka TIDAK PERNAH bisa
-- berhasil. Tabel wallet_transactions juga masih kosong total.
--
-- Solusi: BUAT kolomnya. Ini pilihan yang paling tidak berisiko karena
-- RPC dan kode aplikasi yang sudah ada memang sudah bergantung padanya.
-- Sumber kebenaran saldo tetap tabel `wallets`; users.balance hanya cermin
-- untuk tampilan cepat.
--
-- BUG 2 — CHECK CONSTRAINT MENOLAK JENIS TRANSAKSI BARU
-- -----------------------------------------------------
-- wallet_transactions.type dibatasi CHECK hanya 8 nilai (migrasi 011).
-- Jenis baru 'check_nickname_fee' karena itu DITOLAK:
--     new row for relation "wallet_transactions" violates check constraint
--     "wallet_transactions_type_check"  (kode 23514)
--
-- Solusi: tambahkan 'check_nickname_fee' ke daftar yang diizinkan.
--
-- AMAN DIJALANKAN BERULANG: semua pernyataan memakai IF NOT EXISTS /
-- pemeriksaan, jadi menjalankan ulang tidak merusak apa pun dan tidak
-- menghapus data.
-- ============================================================================

-- ── PERBAIKAN 1: kolom cermin users.balance ────────────────────────────────
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS balance NUMERIC(14, 2) NOT NULL DEFAULT 0.00;

-- Isi nilai awal dari sumber kebenaran (tabel wallets), supaya cermin tidak
-- menampilkan 0 padahal saldo sebenarnya ada. Hanya diisi kalau masih 0,
-- jadi saldo yang sudah benar tidak tertimpa.
UPDATE users u
SET balance = COALESCE(w.total, 0)
FROM (
    SELECT user_id, SUM(balance) AS total
    FROM wallets
    GROUP BY user_id
) w
WHERE u.id = w.user_id
  AND u.balance = 0
  AND w.total > 0;

COMMENT ON COLUMN users.balance IS
    'Cermin saldo untuk tampilan cepat. SUMBER KEBENARAN ada di tabel wallets. Jangan dipakai untuk perhitungan transaksi.';

-- ── PERBAIKAN 2: izinkan jenis transaksi biaya cek nickname ────────────────
ALTER TABLE wallet_transactions
    DROP CONSTRAINT IF EXISTS wallet_transactions_type_check;

ALTER TABLE wallet_transactions
    ADD CONSTRAINT wallet_transactions_type_check CHECK (type IN (
        'TOPUP',
        'PURCHASE',
        'REFUND',
        'ADJUSTMENT',
        'ADMIN_ADJUSTMENT',
        'RESELLER_DEPOSIT',
        'RESELLER_PURCHASE',
        'RESELLER_REFUND',
        -- Biaya cek ID/nickname reseller (Rp50 per cek)
        'check_nickname_fee'
    ));

-- ── PERBAIKAN 3: RPC jadi tahan-banting ───────────────────────────────────
--
-- Kedua RPC di migrasi 011 menulis `UPDATE users SET balance = ...` secara
-- langsung. Kalau kolom itu tidak ada, SELURUH transaksi gagal — padahal
-- ledger dan saldo di tabel wallets sudah benar. Jadi kegagalan kolom
-- cermin yang sifatnya opsional bisa mematikan sistem saldo sepenuhnya.
--
-- Versi di bawah memeriksa dulu apakah kolomnya ada. Kalau tidak ada,
-- bagian itu dilewati tanpa menggagalkan transaksi. Saldo di tabel
-- `wallets` (sumber kebenaran) tetap diperbarui dengan benar.
--
-- Fungsi dibuat ulang persis sama seperti aslinya, kecuali bagian cermin.
CREATE OR REPLACE FUNCTION credit_wallet_atomic(
    p_user_id BIGINT,
    p_type TEXT,
    p_amount NUMERIC(14, 2),
    p_reference_id TEXT,
    p_external_trx_id TEXT DEFAULT NULL,
    p_description TEXT DEFAULT NULL,
    p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB AS $$
DECLARE
    v_wallet wallets%ROWTYPE;
    v_balance_before NUMERIC(14, 2);
    v_balance_after NUMERIC(14, 2);
    v_trx_id UUID;
    v_ada_cermin BOOLEAN;
BEGIN
    IF p_amount <= 0 THEN
        RAISE EXCEPTION 'Nominal credit harus lebih besar dari 0';
    END IF;

    SELECT id INTO v_trx_id FROM wallet_transactions WHERE reference_id = p_reference_id;
    IF v_trx_id IS NOT NULL THEN
        SELECT * INTO v_wallet FROM wallets WHERE user_id = p_user_id;
        RETURN jsonb_build_object(
            'success', true,
            'idempotent', true,
            'message', 'Transaksi sudah diproses sebelumnya',
            'wallet_id', v_wallet.id,
            'balance', v_wallet.balance,
            'balance_after', v_wallet.balance,
            'transaction_id', v_trx_id
        );
    END IF;

    SELECT * INTO v_wallet FROM wallets WHERE user_id = p_user_id FOR UPDATE;

    IF v_wallet.id IS NULL THEN
        INSERT INTO wallets (user_id, balance, status)
        VALUES (p_user_id, 0.00, 'ACTIVE')
        RETURNING * INTO v_wallet;
    END IF;

    IF v_wallet.status <> 'ACTIVE' THEN
        RAISE EXCEPTION 'Dompet saldo sedang dibekukan atau nonaktif';
    END IF;

    v_balance_before := v_wallet.balance;
    v_balance_after := v_balance_before + p_amount;

    UPDATE wallets
    SET balance = v_balance_after,
        updated_at = NOW()
    WHERE id = v_wallet.id;

    INSERT INTO wallet_transactions (
        wallet_id, user_id, type, amount, direction,
        balance_before, balance_after, reference_id,
        external_transaction_id, description, status, metadata
    ) VALUES (
        v_wallet.id, p_user_id, p_type, p_amount, 'IN',
        v_balance_before, v_balance_after, p_reference_id,
        p_external_trx_id, COALESCE(p_description, 'Penambahan saldo'), 'SUCCESS', p_metadata
    ) RETURNING id INTO v_trx_id;

    -- Cermin users.balance: OPSIONAL. Kalau kolomnya tidak ada, jangan
    -- gagalkan transaksi yang sudah sah.
    SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'balance'
    ) INTO v_ada_cermin;

    IF v_ada_cermin THEN
        UPDATE users SET balance = v_balance_after WHERE id = p_user_id;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'idempotent', false,
        'wallet_id', v_wallet.id,
        'balance_before', v_balance_before,
        'balance_after', v_balance_after,
        'amount', p_amount,
        'transaction_id', v_trx_id
    );
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION debit_wallet_atomic(
    p_user_id BIGINT,
    p_type TEXT,
    p_amount NUMERIC(14, 2),
    p_reference_id TEXT,
    p_external_trx_id TEXT DEFAULT NULL,
    p_description TEXT DEFAULT NULL,
    p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB AS $$
DECLARE
    v_wallet wallets%ROWTYPE;
    v_balance_before NUMERIC(14, 2);
    v_balance_after NUMERIC(14, 2);
    v_trx_id UUID;
    v_ada_cermin BOOLEAN;
BEGIN
    IF p_amount <= 0 THEN
        RAISE EXCEPTION 'Nominal debit harus lebih besar dari 0';
    END IF;

    SELECT id INTO v_trx_id FROM wallet_transactions WHERE reference_id = p_reference_id;
    IF v_trx_id IS NOT NULL THEN
        SELECT * INTO v_wallet FROM wallets WHERE user_id = p_user_id;
        RETURN jsonb_build_object(
            'success', true,
            'idempotent', true,
            'message', 'Transaksi sudah diproses sebelumnya',
            'wallet_id', v_wallet.id,
            'balance', v_wallet.balance,
            'balance_after', v_wallet.balance,
            'transaction_id', v_trx_id
        );
    END IF;

    SELECT * INTO v_wallet FROM wallets WHERE user_id = p_user_id FOR UPDATE;

    IF v_wallet.id IS NULL THEN
        RAISE EXCEPTION 'Dompet saldo belum diinisialisasi atau tidak ditemukan';
    END IF;

    IF v_wallet.status <> 'ACTIVE' THEN
        RAISE EXCEPTION 'Dompet saldo sedang dibekukan atau nonaktif';
    END IF;

    v_balance_before := v_wallet.balance;

    IF v_balance_before < p_amount THEN
        RAISE EXCEPTION 'Saldo tidak mencukupi. Saldo saat ini: Rp %, dibutuhkan: Rp %', v_balance_before, p_amount;
    END IF;

    v_balance_after := v_balance_before - p_amount;

    UPDATE wallets
    SET balance = v_balance_after,
        updated_at = NOW()
    WHERE id = v_wallet.id;

    INSERT INTO wallet_transactions (
        wallet_id, user_id, type, amount, direction,
        balance_before, balance_after, reference_id,
        external_transaction_id, description, status, metadata
    ) VALUES (
        v_wallet.id, p_user_id, p_type, p_amount, 'OUT',
        v_balance_before, v_balance_after, p_reference_id,
        p_external_trx_id, COALESCE(p_description, 'Pengurangan saldo'), 'SUCCESS', p_metadata
    ) RETURNING id INTO v_trx_id;

    SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'balance'
    ) INTO v_ada_cermin;

    IF v_ada_cermin THEN
        UPDATE users SET balance = v_balance_after WHERE id = p_user_id;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'idempotent', false,
        'wallet_id', v_wallet.id,
        'balance_before', v_balance_before,
        'balance_after', v_balance_after,
        'amount', p_amount,
        'transaction_id', v_trx_id
    );
END;
$$ LANGUAGE plpgsql;

-- ── PERBAIKAN 4: pulihkan izin akses RPC ──────────────────────────────────
--
-- CREATE OR REPLACE FUNCTION mempertahankan pemilik fungsi, tapi izinnya
-- bisa ikut ter-reset. Migrasi 025 dan 027 sengaja mencabut EXECUTE dari
-- PUBLIC/anon/authenticated dan hanya memberi service_role — itu benar
-- dan harus dipertahankan, supaya anon tidak bisa memanggil RPC saldo.
--
-- Bagian ini memastikan keadaan itu tetap berlaku setelah fungsi dibuat
-- ulang, dan sekaligus memastikan backend (service_role) tetap bisa
-- memanggilnya. Tanpa ini, semua operasi saldo akan gagal "permission
-- denied" dan sistem saldo mati lagi.
REVOKE EXECUTE ON FUNCTION public.credit_wallet_atomic(bigint, text, numeric, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.debit_wallet_atomic(bigint, text, numeric, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.credit_wallet_atomic(bigint, text, numeric, text, text, text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.debit_wallet_atomic(bigint, text, numeric, text, text, text, jsonb) TO service_role;

-- ── PEMERIKSAAN ────────────────────────────────────────────────────────────
DO $$
DECLARE
    v_kolom_ada BOOLEAN;
    v_jenis_boleh BOOLEAN;
    v_credit_ok BOOLEAN;
    v_debit_ok BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'users' AND column_name = 'balance'
    ) INTO v_kolom_ada;

    SELECT pg_get_constraintdef(oid) LIKE '%check_nickname_fee%'
    FROM pg_constraint
    WHERE conname = 'wallet_transactions_type_check'
    INTO v_jenis_boleh;

    SELECT pg_get_functiondef(oid) LIKE '%v_ada_cermin%'
    FROM pg_proc WHERE proname = 'credit_wallet_atomic'
    INTO v_credit_ok;

    SELECT pg_get_functiondef(oid) LIKE '%v_ada_cermin%'
    FROM pg_proc WHERE proname = 'debit_wallet_atomic'
    INTO v_debit_ok;

    IF v_kolom_ada AND COALESCE(v_jenis_boleh, FALSE)
       AND COALESCE(v_credit_ok, FALSE) AND COALESCE(v_debit_ok, FALSE) THEN
        RAISE NOTICE '✅ Migrasi 038 BERHASIL: kolom users.balance ada, jenis check_nickname_fee diizinkan, kedua RPC tahan-banting.';
    ELSE
        RAISE WARNING '⚠️ Migrasi 038 BELUM lengkap. kolom=% jenis=% credit=% debit=%',
            v_kolom_ada, v_jenis_boleh, v_credit_ok, v_debit_ok;
    END IF;
END $$;
