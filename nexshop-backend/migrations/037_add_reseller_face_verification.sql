-- ===========================================================
-- VERIFIKASI WAJAH (SELFIE + LIVENESS) UNTUK PENDAFTARAN RESELLER
--
-- Latar belakang: pendaftaran reseller sebelumnya hanya meminta foto KTP.
-- Itu tidak membuktikan apa pun — siapa saja bisa mengunggah foto KTP milik
-- orang lain tanpa pernah terlihat di depan kamera. Kolom di bawah menyimpan
-- bukti bahwa orang yang mendaftar benar-benar orang yang ada di KTP.
--
-- Cara pembacaannya:
--   * face_match_score  — skor kemiripan 0–100 (makin tinggi makin mirip).
--     Dihitung di perangkat pendaftar, jadi ini BAHAN PERTIMBANGAN admin,
--     bukan bukti yang tidak bisa dipalsukan.
--   * face_liveness_passed — apakah pendaftar berhasil melakukan gerakan
--     yang diminta (menoleh/mendekat). Foto diam & foto layar HP gagal di
--     tahap ini.
--   * face_verified_at — kapan verifikasi dilakukan.
--   * selfie_url — referensi foto selfie, memakai format ref "kyc:<path>"
--     yang SAMA dengan ktp_url, jadi ikut terenkripsi di bucket privat dan
--     hanya bisa dibuka admin lewat GET /api/reseller/admin/kyc-document.
--
-- Semua kolom nullable: pendaftar lama (sebelum fitur ini ada) tetap sah dan
-- ditandai "belum ada verifikasi wajah" di panel admin.
-- ===========================================================

ALTER TABLE public.reseller_applications
    ADD COLUMN IF NOT EXISTS face_match_score INTEGER,
    ADD COLUMN IF NOT EXISTS face_liveness_passed BOOLEAN,
    ADD COLUMN IF NOT EXISTS face_verified_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS selfie_url TEXT;

-- Batasi skor ke rentang yang masuk akal supaya data kotor tidak lolos
-- (mis. 9999 dari klien yang iseng).
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'reseller_applications_face_match_score_check'
    ) THEN
        ALTER TABLE public.reseller_applications
            ADD CONSTRAINT reseller_applications_face_match_score_check
            CHECK (face_match_score IS NULL OR (face_match_score >= 0 AND face_match_score <= 100));
    END IF;
END $$;

-- Memudahkan admin menyaring pengajuan yang wajahnya meragukan.
CREATE INDEX IF NOT EXISTS idx_reseller_applications_face_score
    ON public.reseller_applications (face_match_score);

COMMENT ON COLUMN public.reseller_applications.face_match_score IS
    'Skor kemiripan wajah KTP vs selfie (0-100). Dihitung di perangkat pendaftar, dipakai admin sebagai bahan pertimbangan — bukan bukti anti-palsu.';
COMMENT ON COLUMN public.reseller_applications.face_liveness_passed IS
    'true kalau pendaftar berhasil melakukan gerakan liveness (menoleh/mendekat) saat verifikasi.';
COMMENT ON COLUMN public.reseller_applications.selfie_url IS
    'Referensi foto selfie verifikasi, format "kyc:<path>" (terenkripsi, hanya admin).';
