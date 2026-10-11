"use strict";
/**
 * newsSubscriberController.js
 * Langganan notifikasi berita NexShop News.
 *
 * ARAHAN PEMILIK TOKO (verbatim):
 *   "sama tambahkan fitur langganan biar jdi kalo ada berita baru nexshop
 *    kirim notif"
 *
 * CARA KERJA
 *   Pengunjung mengisi nama + nomor WhatsApp (email opsional) di portal
 *   berita. Data disimpan di tabel kontak WhatsApp pemasaran yang SUDAH ADA
 *   (wa_marketing_contacts) — tabel itu memang dibuat untuk kontak ber-opt-in,
 *   lengkap dengan penanda berhenti (opted_out_at). Karena tidak membuat tabel
 *   baru, tidak dibutuhkan perubahan skema basis data.
 *
 *   Nomor disimpan dalam bentuk 628... (format gateway WA) supaya satu orang
 *   tidak bisa terdaftar dua kali dengan tulisan nomor yang berbeda
 *   (08..., +628..., 628...).
 *
 * KENAPA TIDAK MENYIMPAN "KATEGORI FAVORIT"
 *   Tabel kontak tidak punya kolom preferensi. Menyimpan pilihan yang tidak
 *   bisa dipakai itu menipu pengunjung, jadi kolom itu tidak ada di formulir.
 *
 * KEAMANAN
 *   - Endpoint publik; pembatasan laju ditangani middleware server.
 *   - Nomor tidak pernah dikembalikan ke pemanggil (hanya status).
 *   - Kontak yang pernah berhenti (opted_out_at terisi) yang mendaftar lagi
 *     lewat formulir akan diaktifkan kembali — itu memang kehendak eksplisit
 *     orangnya.
 */

const supabase = require("../config/db");
const { toFonntePhone } = require("../utils/phoneNumber");

const NAMA_MAKS = 80;
const EMAIL_POLA = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Validasi + rapikan masukan formulir. Mengembalikan { ok, pesan, data }. */
function rapikanMasukan(body) {
    const nama = String(body?.name || "").trim().replace(/\s+/g, " ");
    const nomorAsli = String(body?.phone || "").trim();
    const email = String(body?.email || "").trim().toLowerCase();

    if (nama.length < 2) return { ok: false, pesan: "Nama minimal 2 huruf." };
    if (nama.length > NAMA_MAKS) return { ok: false, pesan: `Nama maksimal ${NAMA_MAKS} huruf.` };

    const nomor = toFonntePhone(nomorAsli);
    if (!nomor) return { ok: false, pesan: "Nomor WhatsApp tidak valid. Contoh: 081234567890." };

    if (email && !EMAIL_POLA.test(email)) return { ok: false, pesan: "Alamat email tidak valid." };
    if (email.length > 160) return { ok: false, pesan: "Alamat email terlalu panjang." };

    return { ok: true, data: { nama, nomor, email } };
}

/**
 * POST /api/news/subscribe
 * Body: { name, phone, email? }
 */
exports.subscribe = async (req, res) => {
    try {
        const cek = rapikanMasukan(req.body);
        if (!cek.ok) return res.status(400).json({ success: false, message: cek.pesan });

        const { nama, nomor, email } = cek.data;
        const sekarang = new Date().toISOString();

        // Sudah pernah terdaftar? Kalau ya, perbarui tanpa menimpa data lain
        // (mis. user_id kalau nomor ini ternyata milik pengguna toko).
        const { data: ada } = await supabase
            .from("wa_marketing_contacts")
            .select("id, display_name, email, marketing_opt_in, opted_out_at")
            .eq("phone_normalized", nomor)
            .maybeSingle();

        if (ada) {
            const { error } = await supabase
                .from("wa_marketing_contacts")
                .update({
                    display_name: nama || ada.display_name,
                    email: email || ada.email || null,
                    // Mendaftar lewat formulir = kehendak eksplisit untuk
                    // menerima pesan lagi, jadi status berhenti dicabut.
                    marketing_opt_in: true,
                    opted_out_at: null,
                    updated_at: sekarang
                })
                .eq("id", ada.id);
            if (error) throw error;
        } else {
            const { error } = await supabase
                .from("wa_marketing_contacts")
                .insert([{
                    phone_normalized: nomor,
                    display_name: nama,
                    email: email || null,
                    marketing_opt_in: true,
                    last_inbound_at: null,
                    created_at: sekarang,
                    updated_at: sekarang
                }]);
            if (error) throw error;
        }

        return res.json({
            success: true,
            message: email
                ? "Terdaftar. Notifikasi berita baru akan dikirim ke WhatsApp dan email kamu."
                : "Terdaftar. Notifikasi berita baru akan dikirim ke WhatsApp kamu."
        });
    } catch (err) {
        console.error("newsSubscriber.subscribe error:", err);
        return res.status(500).json({ success: false, message: "Server gagal menyimpan langganan. Coba lagi sebentar lagi." });
    }
};

// Dipakai skrip uji supaya aturan validasi tidak diuji lewat HTTP saja.
exports._rapikanMasukan = rapikanMasukan;
