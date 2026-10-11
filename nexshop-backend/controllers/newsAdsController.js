"use strict";
/**
 * newsAdsController.js
 * Iklan portal berita NexShop News.
 *
 * ARAHAN PEMILIK TOKO (verbatim):
 *   "bagusin lagi tambahkan fitur fitur berita lagi biar proper trs
 *    tambahkan siapa tau ada pihak yg mau isi iklan"
 *
 * ENDPOINT PUBLIK
 *   GET  /api/news/ads?slot=header      -- iklan yang sedang tayang di slot itu
 *   GET  /api/news/ads/klik/:id         -- hitung klik lalu alihkan ke tautan
 *   POST /api/news/pasang-iklan         -- permintaan pemasangan iklan
 *
 * ENDPOINT ADMIN (wajib login admin)
 *   GET    /api/news/admin/ads
 *   POST   /api/news/admin/ads
 *   PUT    /api/news/admin/ads/:id
 *   DELETE /api/news/admin/ads/:id
 *   PATCH  /api/news/admin/ads/permintaan/:id   -- ubah status permintaan
 *
 * KEAMANAN
 *   - Endpoint publik hanya mengembalikan iklan yang SEDANG tayang.
 *   - Endpoint admin dilindungi authMiddleware + adminMiddleware.
 *   - Tautan iklan wajib http(s) dan bukan alamat lokal (cegah open redirect
 *     ke alamat dalam jaringan).
 *   - Permintaan pemasangan dibatasi panjangnya dan diberi jeda laju di
 *     middleware server.
 */

const store = require("../services/newsAdsStore");
const pushStore = require("../services/newsPushStore");
const supabase = require("../config/db");
const { notify } = require("../config/notify");

/* ── Pemeriksa bersama ─────────────────────────────────────────────────── */

function urlAman(nilai, { gambar = false } = {}) {
    const t = String(nilai || "").trim();
    if (!t) return gambar ? "" : "";
    try {
        const u = new URL(t);
        if (!["https:", "http:"].includes(u.protocol)) return null;
        const host = u.hostname.toLowerCase();
        if (["localhost", "127.0.0.1", "::1", "0.0.0.0"].includes(host) || host.endsWith(".local")) return null;
        return t.slice(0, 500);
    } catch (_) {
        return null;
    }
}

/* ── PUBLIK ────────────────────────────────────────────────────────────── */

/**
 * GET /api/news/ads?slot=header
 * Mengembalikan iklan yang sedang tayang, sekaligus menghitung tayangan.
 */
exports.daftar = async (req, res) => {
    try {
        const slot = String(req.query.slot || "").trim();
        if (!store.SLOT_SAH.includes(slot)) {
            return res.status(400).json({ success: false, message: "Slot iklan tidak dikenal." });
        }

        const iklan = store.iklanAktif(slot);
        // Hitung tayangan (satu kali per iklan per permintaan halaman)
        iklan.forEach((x) => store.catatTayang(x.id, 1));

        return res.json({
            success: true,
            data: iklan.map((x) => ({
                id: x.id,
                pemasang: x.pemasang,
                judul: x.judul,
                teks: x.teks,
                gambar_url: x.gambar_url,
                // Tautan diklik lewat endpoint penghitung, bukan langsung
                link: `/api/news/ads/klik/${encodeURIComponent(x.id)}`
            }))
        });
    } catch (err) {
        console.error("newsAds.daftar error:", err);
        return res.status(500).json({ success: false, message: "Server gagal memuat iklan." });
    }
};

/** GET /api/news/ads/klik/:id — hitung klik lalu alihkan. */
exports.klik = async (req, res) => {
    try {
        const tautan = store.catatKlik(String(req.params.id || ""));
        if (!tautan) return res.status(404).send("Iklan tidak ditemukan.");
        const aman = urlAman(tautan);
        if (!aman) return res.status(400).send("Tautan iklan tidak valid.");
        return res.redirect(302, aman);
    } catch (err) {
        console.error("newsAds.klik error:", err);
        return res.status(500).send("Server gagal memproses klik.");
    }
};

/**
 * POST /api/news/pasang-iklan
 * Body: { nama, kontak, usaha?, slot?, pesan? }
 */
exports.pasangIklan = async (req, res) => {
    try {
        const nama = String(req.body?.nama || "").trim();
        const kontak = String(req.body?.kontak || "").trim();
        if (nama.length < 2) return res.status(400).json({ success: false, message: "Nama minimal 2 huruf." });
        if (kontak.length < 5) return res.status(400).json({ success: false, message: "Isi kontak yang bisa dihubungi (WhatsApp atau email)." });

        const baris = store.tambahPermintaan({
            nama,
            kontak,
            usaha: req.body?.usaha,
            slot: req.body?.slot,
            pesan: req.body?.pesan
        });

        // Beri tahu pemilik toko lewat saluran notifikasi yang sudah ada
        // (Telegram/admin). Kegagalan notifikasi tidak menggagalkan permintaan.
        try {
            await notify("iklan", [
                "📣 Permintaan pemasangan iklan baru",
                `Nama   : ${baris.nama}`,
                `Kontak : ${baris.kontak}`,
                baris.usaha ? `Usaha  : ${baris.usaha}` : "",
                baris.slot ? `Slot   : ${baris.slot}` : "",
                baris.pesan ? `Pesan  : ${baris.pesan.slice(0, 300)}` : "",
                "",
                "Lihat di dashboard admin → Iklan Berita."
            ].filter(Boolean).join("\n"));
        } catch (e) {
            console.log("notify iklan gagal:", e && e.message);
        }

        return res.json({
            success: true,
            message: "Permintaan terkirim. Tim NexShop akan menghubungi kamu lewat kontak yang diisi."
        });
    } catch (err) {
        console.error("newsAds.pasangIklan error:", err);
        return res.status(500).json({ success: false, message: "Server gagal menyimpan permintaan. Coba lagi sebentar lagi." });
    }
};

/* ── Media kit untuk halaman /pasang-iklan ─────────────────────────────── */

/**
 * GET /api/news/media-kit
 * Angka NYATA untuk calon pemasang iklan: jumlah artikel, total dibaca,
 * jumlah pelanggan notifikasi, dan kontak toko. Tidak ada angka karangan —
 * semuanya dihitung dari basis data dan penyimpanan saat diminta.
 */
exports.mediaKit = async (req, res) => {
    try {
        const sekarang = new Date().toISOString();

        // Jumlah artikel terbit + total dibaca
        const { data: artikel, count } = await supabase
            .from("news_articles")
            .select("view_count", { count: "exact" })
            .eq("status", "published")
            .lte("published_at", sekarang);

        const totalDibaca = (artikel || []).reduce((s, a) => s + Number(a.view_count || 0), 0);

        // Pelanggan notifikasi: perangkat web push + kontak WhatsApp ber-opt-in
        const jumlahPush = pushStore.baca().pushSubscriptions.length;
        let jumlahWa = 0;
        try {
            const { count: c } = await supabase
                .from("wa_marketing_contacts")
                .select("id", { count: "exact", head: true })
                .eq("marketing_opt_in", true)
                .is("opted_out_at", null);
            jumlahWa = c || 0;
        } catch (_) {}

        // Kontak toko (nomor publik yang memang sudah ditampilkan di situs)
        let kontakWa = "";
        let kontakEmail = "";
        try {
            const { getStoreSettings } = require("../config/settings");
            const s = await getStoreSettings({ fresh: false });
            kontakWa = String(s?.contact_phone || "").replace(/\D/g, "");
            if (kontakWa.startsWith("0")) kontakWa = "62" + kontakWa.slice(1);
            kontakEmail = String(s?.contact_email || s?.store_email || "").trim();
        } catch (_) {}

        return res.json({
            success: true,
            data: {
                totalArtikel: count || (artikel || []).length,
                totalDibaca,
                pelangganNotifikasi: jumlahPush + jumlahWa,
                kontakWa,
                kontakEmail
            }
        });
    } catch (err) {
        console.error("newsAds.mediaKit error:", err);
        return res.status(500).json({ success: false, message: "Server gagal memuat data." });
    }
};

/* ── ADMIN ─────────────────────────────────────────────────────────────── */

/** GET /api/news/admin/ads */
exports.adminDaftar = async (req, res) => {
    try {
        const data = store.baca();
        return res.json({
            success: true,
            data: data.iklan,
            permintaan: data.permintaan,
            ringkasan: store.ringkasan()
        });
    } catch (err) {
        console.error("newsAds.adminDaftar error:", err);
        return res.status(500).json({ success: false, message: "Server gagal memuat data iklan." });
    }
};

/** POST /api/news/admin/ads */
exports.adminTambah = async (req, res) => {
    try {
        const b = req.body || {};
        const pemasang = String(b.pemasang || "").trim();
        if (pemasang.length < 2) return res.status(400).json({ success: false, message: "Nama pemasang wajib diisi." });

        const link = urlAman(b.link_url);
        if (b.link_url && !link) return res.status(400).json({ success: false, message: "Tautan iklan tidak valid (harus http/https, bukan alamat lokal)." });
        const gambar = urlAman(b.gambar_url);
        if (b.gambar_url && !gambar) return res.status(400).json({ success: false, message: "Alamat gambar tidak valid (harus http/https)." });

        const baris = store.tambahIklan({ ...b, pemasang, link_url: link || "", gambar_url: gambar || "" });
        return res.json({ success: true, data: baris, message: "Iklan ditambahkan." });
    } catch (err) {
        console.error("newsAds.adminTambah error:", err);
        return res.status(500).json({ success: false, message: "Server gagal menambah iklan." });
    }
};

/** PUT /api/news/admin/ads/:id */
exports.adminUbah = async (req, res) => {
    try {
        const b = req.body || {};
        const link = urlAman(b.link_url);
        if (b.link_url && !link) return res.status(400).json({ success: false, message: "Tautan iklan tidak valid." });
        const gambar = urlAman(b.gambar_url);
        if (b.gambar_url && !gambar) return res.status(400).json({ success: false, message: "Alamat gambar tidak valid." });

        const baris = store.ubahIklan(String(req.params.id || ""), { ...b, link_url: link || "", gambar_url: gambar || "" });
        if (!baris) return res.status(404).json({ success: false, message: "Iklan tidak ditemukan." });
        return res.json({ success: true, data: baris, message: "Iklan diperbarui." });
    } catch (err) {
        console.error("newsAds.adminUbah error:", err);
        return res.status(500).json({ success: false, message: "Server gagal memperbarui iklan." });
    }
};

/** DELETE /api/news/admin/ads/:id */
exports.adminHapus = async (req, res) => {
    try {
        const jumlah = store.hapusIklan(String(req.params.id || ""));
        if (!jumlah) return res.status(404).json({ success: false, message: "Iklan tidak ditemukan." });
        return res.json({ success: true, message: "Iklan dihapus." });
    } catch (err) {
        console.error("newsAds.adminHapus error:", err);
        return res.status(500).json({ success: false, message: "Server gagal menghapus iklan." });
    }
};

/** PATCH /api/news/admin/ads/permintaan/:id  Body: { status } */
exports.adminStatusPermintaan = async (req, res) => {
    try {
        const baris = store.ubahStatusPermintaan(String(req.params.id || ""), String(req.body?.status || ""));
        if (!baris) return res.status(404).json({ success: false, message: "Permintaan tidak ditemukan." });
        return res.json({ success: true, data: baris, message: "Status diperbarui." });
    } catch (err) {
        console.error("newsAds.adminStatusPermintaan error:", err);
        return res.status(500).json({ success: false, message: "Server gagal memperbarui status." });
    }
};
