const supabase = require("../config/db");

// ===========================================================
// PROMO MARKETPLACE
//
// TERPISAH dari dua sistem promo lain yang sudah ada:
//   - `promo_slides`   -> banner/carousel di halaman TOPUP (gambar)
//   - `promo_codes`    -> kode diskon yang divalidasi saat CHECKOUT
//   - tabel ini         -> kartu promo berstruktur di sidebar MARKETPLACE
//
// Ketiganya sengaja tidak saling bergantung. Menggabungkan mereka akan
// memaksa banner topup dan kartu marketplace berbagi kolom yang sama,
// padahal bentuk datanya berbeda.
// ===========================================================

const NOT_SETUP_CODE = "MARKETPLACE_PROMO_NOT_SETUP";
const NOT_SETUP_MESSAGE =
    "Fitur promo marketplace belum di-setup. Jalankan migrasi 031_create_marketplace_promos.sql di Supabase SQL Editor.";

// Warna aksen yang dikenal frontend. Nilai di luar daftar ini tidak ditolak
// (supaya admin bisa menambah warna lewat CSS tanpa migrasi), tapi
// dikembalikan sebagai 'primary' agar kartunya tidak tampil tanpa warna.
const ACCENTS = ["primary", "amber", "violet", "emerald", "rose"];
const DEFAULT_ACCENT = "primary";

// Deteksi "tabel belum ada" dari Supabase. Kode yang muncul:
//   42P01 = relation does not exist
//   PGRST205 = tabel tidak ada di schema cache
//   42703 = kolom tidak ada (migrasi versi lama)
function isMissingTable(error) {
    if (!error) return false;
    const code = String(error.code || "");
    const msg = String(error.message || "");
    return (
        code === "42P01" ||
        code === "PGRST205" ||
        code === "42703" ||
        /relation .* does not exist/i.test(msg) ||
        /could not find the table/i.test(msg)
    );
}

function normalizeAccent(value) {
    const accent = String(value || "").trim().toLowerCase();
    return ACCENTS.includes(accent) ? accent : DEFAULT_ACCENT;
}

// Validasi bentuk UUID SEBELUM menyentuh database.
//
// Kenapa: kolom `id` bertipe UUID, jadi id yang bukan UUID membuat Postgres
// melempar "invalid input syntax for type uuid". Tanpa pemeriksaan ini, salah
// ketik id di URL dilaporkan sebagai 500 "Server Error" dan memenuhi log dengan
// error palsu — padahal itu murni kesalahan pemanggil, bukan kerusakan server.
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value) {
    return UUID_PATTERN.test(String(value || "").trim());
}

// Admin boleh mengirim '' untuk mengosongkan kolom opsional. Disimpan sebagai
// NULL, bukan string kosong, supaya "kosong" hanya punya satu arti.
function optionalText(value, maxLength) {
    if (value === undefined) return undefined;
    const text = String(value === null ? "" : value).trim();
    if (!text) return null;
    return text.slice(0, maxLength);
}

function optionalDate(value) {
    if (value === undefined) return undefined;
    const text = String(value === null ? "" : value).trim();
    if (!text) return null;
    const parsed = new Date(text);
    if (Number.isNaN(parsed.getTime())) return undefined; // nilai tidak valid -> jangan diubah
    return parsed.toISOString();
}

function optionalPositiveInt(value) {
    if (value === undefined) return undefined;
    const text = String(value === null ? "" : value).trim();
    if (!text) return null;
    const number = Number(text);
    if (!Number.isInteger(number) || number <= 0) return undefined;
    return number;
}

/**
 * Apakah promo sedang dalam masa tayang?
 *
 * Dipakai juga oleh endpoint publik, jadi aturannya hanya ada di satu tempat.
 * Promo tanpa jadwal selalu dianggap tayang.
 */
function isWithinSchedule(promo, now = new Date()) {
    if (promo.starts_at && new Date(promo.starts_at) > now) return false;
    if (promo.ends_at && new Date(promo.ends_at) <= now) return false;
    return true;
}

function isQuotaLeft(promo) {
    if (promo.max_claims === null || promo.max_claims === undefined) return true;
    return Number(promo.claimed_count || 0) < Number(promo.max_claims);
}

/**
 * PUBLIK — kartu promo untuk sidebar marketplace.
 *
 * Hanya mengembalikan yang AKTIF, sedang tayang, dan kuotanya masih ada.
 * Kolom internal (claimed_count, max_claims) tidak dikirim: itu urusan admin,
 * dan mengirimnya hanya membocorkan angka bisnis ke pengunjung.
 */
exports.getPublicPromos = async (req, res) => {
    try {
        const { data, error } = await supabase
            .from("marketplace_promos")
            .select("id, badge_text, title, description, promo_code, cta_text, cta_link, terms, accent, sort_order, starts_at, ends_at, max_claims, claimed_count")
            .eq("is_active", true)
            .order("sort_order", { ascending: true })
            .order("created_at", { ascending: false });

        if (error) {
            if (isMissingTable(error)) {
                // Jangan 500: tabel yang belum dimigrasi bukan kerusakan server.
                return res.status(503).json({ code: NOT_SETUP_CODE, message: NOT_SETUP_MESSAGE, promos: [] });
            }
            console.error("getPublicPromos:", error.message);
            return res.status(500).json({ message: "Gagal memuat promo", promos: [] });
        }

        const now = new Date();
        const live = (data || [])
            .filter((promo) => isWithinSchedule(promo, now) && isQuotaLeft(promo))
            .map((promo) => ({
                id: promo.id,
                badge_text: promo.badge_text,
                title: promo.title,
                description: promo.description,
                promo_code: promo.promo_code,
                cta_text: promo.cta_text,
                cta_link: promo.cta_link,
                terms: promo.terms,
                accent: normalizeAccent(promo.accent),
                sort_order: promo.sort_order
            }));

        res.setHeader("Cache-Control", "public, max-age=60");
        res.json({ promos: live });
    } catch (err) {
        console.error("getPublicPromos:", err.message);
        res.status(500).json({ message: "Server Error", promos: [] });
    }
};

/**
 * ADMIN — semua promo termasuk yang nonaktif, supaya bisa dikelola.
 */
exports.getAllPromosAdmin = async (req, res) => {
    if (!["admin", "staff"].includes(req.user.role)) {
        return res.status(403).json({ message: "Akses ditolak, khusus admin" });
    }

    try {
        const { data, error } = await supabase
            .from("marketplace_promos")
            .select("*")
            .order("sort_order", { ascending: true })
            .order("created_at", { ascending: false });

        if (error) {
            if (isMissingTable(error)) {
                return res.status(503).json({ code: NOT_SETUP_CODE, message: NOT_SETUP_MESSAGE, promos: [] });
            }
            console.error("getAllPromosAdmin:", error.message);
            return res.status(500).json({ message: "Gagal memuat promo" });
        }

        res.json({ promos: data || [] });
    } catch (err) {
        console.error("getAllPromosAdmin:", err.message);
        res.status(500).json({ message: "Server Error" });
    }
};

exports.createPromo = async (req, res) => {
    if (!["admin", "staff"].includes(req.user.role)) {
        return res.status(403).json({ message: "Akses ditolak, khusus admin" });
    }

    const title = String(req.body.title || "").trim();
    if (!title) {
        return res.status(400).json({ message: "Judul promo wajib diisi" });
    }
    if (title.length > 70) {
        return res.status(400).json({ message: "Judul promo maksimal 70 karakter" });
    }

    try {
        const payload = {
            title,
            badge_text: optionalText(req.body.badge_text, 24) ?? null,
            description: optionalText(req.body.description, 220) ?? null,
            promo_code: optionalText(req.body.promo_code, 40) ?? null,
            cta_text: optionalText(req.body.cta_text, 30) ?? null,
            cta_link: optionalText(req.body.cta_link, 300) ?? null,
            terms: optionalText(req.body.terms, 160) ?? null,
            accent: normalizeAccent(req.body.accent),
            is_active: req.body.is_active !== undefined
                ? (req.body.is_active === "true" || req.body.is_active === true)
                : true,
            sort_order: Number.isFinite(Number(req.body.sort_order)) ? Number(req.body.sort_order) : 0
        };

        const startsAt = optionalDate(req.body.starts_at);
        if (startsAt !== undefined) payload.starts_at = startsAt;
        const endsAt = optionalDate(req.body.ends_at);
        if (endsAt !== undefined) payload.ends_at = endsAt;
        const maxClaims = optionalPositiveInt(req.body.max_claims);
        if (maxClaims !== undefined) payload.max_claims = maxClaims;

        // Masa tayang terbalik ditolak DI SINI supaya admin dapat pesan yang
        // jelas, bukan error constraint dari database.
        if (payload.starts_at && payload.ends_at && new Date(payload.ends_at) <= new Date(payload.starts_at)) {
            return res.status(400).json({ message: "Tanggal berakhir harus setelah tanggal mulai" });
        }

        const { data, error } = await supabase
            .from("marketplace_promos")
            .insert([payload])
            .select();

        if (error) {
            if (isMissingTable(error)) {
                return res.status(503).json({ code: NOT_SETUP_CODE, message: NOT_SETUP_MESSAGE });
            }
            // Kode promo kembar punya UNIQUE index — jelaskan, jangan bocorkan SQL.
            if (String(error.code) === "23505") {
                return res.status(409).json({ message: "Kode promo itu sudah dipakai promo lain" });
            }
            console.error("createPromo:", error.message);
            return res.status(500).json({ message: "Gagal membuat promo" });
        }

        res.status(201).json({ message: "Promo berhasil dibuat", data: data[0] });
    } catch (err) {
        console.error("createPromo:", err.message);
        res.status(500).json({ message: err.message || "Server Error" });
    }
};

exports.updatePromo = async (req, res) => {
    if (!["admin", "staff"].includes(req.user.role)) {
        return res.status(403).json({ message: "Akses ditolak, khusus admin" });
    }

    const { id } = req.params;
    if (!id) return res.status(400).json({ message: "ID promo wajib diisi" });
    if (!isUuid(id)) return res.status(400).json({ message: "ID promo tidak valid" });

    try {
        const payload = {};

        if (req.body.title !== undefined) {
            const title = String(req.body.title || "").trim();
            if (!title) return res.status(400).json({ message: "Judul promo tidak boleh kosong" });
            if (title.length > 70) return res.status(400).json({ message: "Judul promo maksimal 70 karakter" });
            payload.title = title;
        }

        for (const [field, maxLength] of [["badge_text", 24], ["description", 220], ["promo_code", 40], ["cta_text", 30], ["cta_link", 300], ["terms", 160]]) {
            const value = optionalText(req.body[field], maxLength);
            if (value !== undefined) payload[field] = value;
        }

        if (req.body.accent !== undefined) payload.accent = normalizeAccent(req.body.accent);
        if (req.body.is_active !== undefined) {
            payload.is_active = req.body.is_active === "true" || req.body.is_active === true;
        }
        if (req.body.sort_order !== undefined && Number.isFinite(Number(req.body.sort_order))) {
            payload.sort_order = Number(req.body.sort_order);
        }

        const startsAt = optionalDate(req.body.starts_at);
        if (startsAt !== undefined) payload.starts_at = startsAt;
        const endsAt = optionalDate(req.body.ends_at);
        if (endsAt !== undefined) payload.ends_at = endsAt;
        const maxClaims = optionalPositiveInt(req.body.max_claims);
        if (maxClaims !== undefined) payload.max_claims = maxClaims;

        if (!Object.keys(payload).length) {
            return res.status(400).json({ message: "Tidak ada perubahan yang dikirim" });
        }

        // Masa tayang diperiksa terhadap nilai GABUNGAN (lama + baru), bukan
        // hanya yang dikirim — kalau tidak, mengubah salah satu saja bisa
        // menghasilkan rentang terbalik tanpa terdeteksi.
        if (payload.starts_at !== undefined || payload.ends_at !== undefined) {
            const { data: current } = await supabase
                .from("marketplace_promos")
                .select("starts_at, ends_at")
                .eq("id", id)
                .maybeSingle();

            const start = payload.starts_at !== undefined ? payload.starts_at : current?.starts_at;
            const end = payload.ends_at !== undefined ? payload.ends_at : current?.ends_at;
            if (start && end && new Date(end) <= new Date(start)) {
                return res.status(400).json({ message: "Tanggal berakhir harus setelah tanggal mulai" });
            }
        }

        const { data, error } = await supabase
            .from("marketplace_promos")
            .update(payload)
            .eq("id", id)
            .select();

        if (error) {
            if (isMissingTable(error)) {
                return res.status(503).json({ code: NOT_SETUP_CODE, message: NOT_SETUP_MESSAGE });
            }
            if (String(error.code) === "23505") {
                return res.status(409).json({ message: "Kode promo itu sudah dipakai promo lain" });
            }
            console.error("updatePromo:", error.message);
            return res.status(500).json({ message: "Gagal memperbarui promo" });
        }

        if (!data || !data.length) {
            return res.status(404).json({ message: "Promo tidak ditemukan" });
        }

        res.json({ message: "Promo berhasil diperbarui", data: data[0] });
    } catch (err) {
        console.error("updatePromo:", err.message);
        res.status(500).json({ message: err.message || "Server Error" });
    }
};

exports.deletePromo = async (req, res) => {
    if (!["admin", "staff"].includes(req.user.role)) {
        return res.status(403).json({ message: "Akses ditolak, khusus admin" });
    }

    const { id } = req.params;
    if (!id) return res.status(400).json({ message: "ID promo wajib diisi" });
    if (!isUuid(id)) return res.status(400).json({ message: "ID promo tidak valid" });

    try {
        const { data, error } = await supabase
            .from("marketplace_promos")
            .delete()
            .eq("id", id)
            .select("id");

        if (error) {
            if (isMissingTable(error)) {
                return res.status(503).json({ code: NOT_SETUP_CODE, message: NOT_SETUP_MESSAGE });
            }
            console.error("deletePromo:", error.message);
            return res.status(500).json({ message: "Gagal menghapus promo" });
        }

        if (!data || !data.length) {
            return res.status(404).json({ message: "Promo tidak ditemukan" });
        }

        res.json({ message: "Promo berhasil dihapus" });
    } catch (err) {
        console.error("deletePromo:", err.message);
        res.status(500).json({ message: "Server Error" });
    }
};

// Diekspor untuk dipakai test — logika jadwal dan kuota diuji langsung tanpa
// perlu database.
exports._internal = { isWithinSchedule, isQuotaLeft, normalizeAccent, isMissingTable, ACCENTS };
