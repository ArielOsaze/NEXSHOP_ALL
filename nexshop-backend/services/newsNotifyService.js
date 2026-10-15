"use strict";
/**
 * newsNotifyService.js
 * Mengirim notifikasi saat ada berita baru di portal NexShop News.
 *
 * ARAHAN PEMILIK TOKO (verbatim):
 *   "sama tambahkan fitur langganan biar jdi kalo ada berita baru nexshop
 *    kirim notif"
 *   "notif berita dr atas gitu langsung dr web apa bisa"
 *   "jd notif di hp masuk dr web"
 *
 * TIGA SALURAN
 *   1. WEB PUSH (utama) — notifikasi sistem yang muncul di layar HP
 *      pengunjung, langsung dari web, tanpa WhatsApp/email. Pengunjung
 *      cukup menekan "Izinkan" sekali.
 *   2. WHATSAPP — untuk pelanggan yang mengisi nomor di formulir langganan.
 *      Memakai gateway WA toko yang sudah ada, dengan jeda antar pesan
 *      supaya nomor tidak diblokir.
 *   3. EMAIL — untuk pelanggan yang mengisi email (lewat Brevo).
 *
 * JADWAL & PENGAMAN
 *   - Push: paling cepat 30 menit sekali, isinya berita terbaru + jumlah.
 *   - WhatsApp/email: paling cepat 3 jam sekali (digest s.d. 5 judul),
 *     per kontak dibatasi 6 jam sekali.
 *   Kenapa tidak tiap artikel? Redaksi sering menerbitkan puluhan berita
 *   sekaligus; mengirim satu pesan per artikel akan membanjiri pelanggan
 *   dan berisiko nomor WA diblokir.
 *
 * IDEMPOTEN
 *   Waktu kirim terakhir dicatat di newsPushStore, jadi artikel yang sama
 *   tidak pernah dikirim dua kali.
 */

const webpush = require("web-push");
const supabase = require("../config/db");
const store = require("./newsPushStore");
const { sendMarketingMessage } = require("./waMarketingService");
const { shouldSendCampaignToContact } = require("./waMarketingRules");
const { sendNewsDigestEmail } = require("../config/mailer");

const SITUS = (process.env.FRONTEND_URL || "https://nexshop.cloud").replace(/\/$/, "");

const JEDA_PUSH_MS = 30 * 60 * 1000;        // push paling cepat 30 menit sekali
const JEDA_DIGEST_MS = 3 * 60 * 60 * 1000;  // WA/email paling cepat 3 jam sekali
const JEDA_KONTAK_JAM = 6;                  // satu kontak maksimal sekali per 6 jam
const JEDA_KIRIM_WA_MS = Math.max(800, Number(process.env.NEWS_WA_THROTTLE_MS || 1500));
const JEDA_KIRIM_EMAIL_MS = 300;
const MAKS_PUSH_PER_SIKLUS = 500;
const MAKS_WA_PER_SIKLUS = 300;
const MAKS_EMAIL_PER_SIKLUS = 300;

let _sedangJalan = false;

function potong(teks, maks) {
    const t = String(teks || "").trim();
    return t.length > maks ? t.slice(0, maks - 1).trimEnd() + "…" : t;
}

function jeda(ms) {
    return new Promise((r) => setTimeout(r, ms));
}

/** Artikel yang terbit setelah waktu tertentu (urut terbaru dulu). */
async function artikelBaruSejak(sejakIso, maks) {
    const now = new Date().toISOString();
    const { data, error, count } = await supabase
        .from("news_articles")
        .select("id, title, slug, category, published_at, created_at, image_url", { count: "exact" })
        .eq("status", "published")
        .lte("published_at", now)
        .or(`published_at.gt.${sejakIso},created_at.gt.${sejakIso}`)
        .order("created_at", { ascending: false })
        .limit(maks);
    if (error) throw error;
    return { daftar: data || [], jumlah: count || (data || []).length };
}

/* ═══════════════════════════════════════════════════════════════════════
   1. WEB PUSH
   ═══════════════════════════════════════════════════════════════════════ */

function siapkanWebPush() {
    const publik = String(process.env.VAPID_PUBLIC_KEY || "").trim();
    const privat = String(process.env.VAPID_PRIVATE_KEY || "").trim();
    const subjek = String(process.env.VAPID_SUBJECT || "mailto:nexshop.my.id@gmail.com").trim();
    if (!publik || !privat) return null;
    webpush.setVapidDetails(subjek, publik, privat);
    return { publik };
}

async function kirimPush({ sekarang, paksa, dryRun }) {
    const hasil = { dicek: 0, dikirim: 0, gagal: 0, dibuang: 0, dilewati: null };

    const kunci = siapkanWebPush();
    if (!kunci) { hasil.dilewati = "kunci VAPID belum diisi"; return hasil; }

    const data = store.baca();
    const langganan = data.pushSubscriptions;
    hasil.dicek = langganan.length;
    if (!langganan.length) { hasil.dilewati = "belum ada perangkat berlangganan"; return hasil; }

    const sejak = data.terakhirPush || new Date(sekarang.getTime() - 6 * 60 * 60 * 1000).toISOString();
    if (!paksa && data.terakhirPush && sekarang.getTime() - new Date(data.terakhirPush).getTime() < JEDA_PUSH_MS) {
        hasil.dilewati = "jeda 30 menit belum lewat";
        return hasil;
    }

    const { daftar, jumlah } = await artikelBaruSejak(sejak, 1);
    if (!daftar.length) { hasil.dilewati = "tidak ada berita baru"; return hasil; }

    const utama = daftar[0];
    const muatan = JSON.stringify({
        title: potong(utama.title, 95),
        body: jumlah > 1
            ? `Dan ${jumlah - 1} berita baru lain sudah tayang di NexShop News.`
            : "Berita baru sudah tayang di NexShop News.",
        url: `/berita/${encodeURIComponent(utama.slug)}`,
        icon: "/images/nexshop-logo-192.png",
        badge: "/images/nexshop-logo-192.png",
        tag: "nexshop-news"
    });

    const mati = [];
    for (const sub of langganan.slice(0, MAKS_PUSH_PER_SIKLUS)) {
        if (dryRun) { hasil.dikirim++; continue; }
        try {
            await webpush.sendNotification(
                { endpoint: sub.endpoint, keys: { p256dh: sub.keys?.p256dh, auth: sub.keys?.auth } },
                muatan,
                { TTL: 12 * 60 * 60 }
            );
            hasil.dikirim++;
        } catch (err) {
            const kode = err?.statusCode || 0;
            // 404/410 = langganan sudah tidak berlaku (peramban memasang ulang
            // atau pengguna mencabut izin). Simpan tidak berguna, buang.
            if (kode === 404 || kode === 410) mati.push(sub.endpoint);
            else hasil.gagal++;
        }
    }

    if (mati.length && !dryRun) hasil.dibuang = store.hapusBanyak(mati);
    if (!dryRun) store.catatPush(sekarang.toISOString());
    return hasil;
}

/* ═══════════════════════════════════════════════════════════════════════
   2 & 3. DIGEST WHATSAPP + EMAIL
   ═══════════════════════════════════════════════════════════════════════ */

function pesanWaDigest(nama, artikel, jumlahTotal) {
    const baris = artikel.map((a, i) => `${i + 1}. ${a.title}\n${SITUS}/berita/${encodeURIComponent(a.slug)}`).join("\n\n");
    const sisa = jumlahTotal - artikel.length;
    return [
        `Halo ${nama || "Sahabat NexShop"},`,
        "",
        "Ada berita baru di NexShop News:",
        "",
        baris,
        sisa > 0 ? `\nDan ${sisa} berita lain sudah tayang.` : "",
        "",
        `Semua berita: ${SITUS}/berita`,
        "",
        "Balas STOP untuk berhenti menerima notifikasi ini."
    ].filter((x) => x !== "").join("\n");
}

async function kirimDigest({ sekarang, paksa, dryRun }) {
    const hasil = { kontakWa: 0, waTerkirim: 0, waGagal: 0, kontakEmail: 0, emailTerkirim: 0, emailGagal: 0, dilewati: null };

    const data = store.baca();
    if (!paksa && data.terakhirDigest && sekarang.getTime() - new Date(data.terakhirDigest).getTime() < JEDA_DIGEST_MS) {
        hasil.dilewati = "jeda 3 jam belum lewat";
        return hasil;
    }

    const sejak = data.terakhirDigest || new Date(sekarang.getTime() - 24 * 60 * 60 * 1000).toISOString();
    const { daftar, jumlah } = await artikelBaruSejak(sejak, 5);
    if (!daftar.length) { hasil.dilewati = "tidak ada berita baru"; return hasil; }

    // Kontak yang benar-benar minta dikirimi pesan (opt-in, tidak berhenti).
    const { data: kontak, error } = await supabase
        .from("wa_marketing_contacts")
        .select("id, display_name, phone_normalized, email, marketing_opt_in, opted_out_at, last_outbound_at")
        .eq("marketing_opt_in", true)
        .is("opted_out_at", null);
    if (error) throw error;

    const daftarKontak = kontak || [];
    hasil.kontakWa = daftarKontak.length;
    hasil.kontakEmail = daftarKontak.filter((k) => k.email).length;

    if (!daftarKontak.length) { hasil.dilewati = "belum ada pelanggan berlangganan"; return hasil; }

    const artikelUntukPesan = daftar.map((a) => ({ title: a.title, slug: a.slug, category: a.category, url: `${SITUS}/berita/${encodeURIComponent(a.slug)}` }));

    // ── WhatsApp ──
    let hitungWa = 0;
    for (const k of daftarKontak) {
        if (hitungWa >= MAKS_WA_PER_SIKLUS) break;
        const boleh = shouldSendCampaignToContact({
            marketingOptIn: k.marketing_opt_in,
            optedOutAt: k.opted_out_at,
            lastSentAt: k.last_outbound_at,
            now: sekarang,
            cooldownHours: JEDA_KONTAK_JAM
        });
        if (!boleh) continue;
        hitungWa++;

        if (dryRun) { hasil.waTerkirim++; continue; }

        const pesan = pesanWaDigest(k.display_name, artikelUntukPesan, jumlah);
        const kirim = await sendMarketingMessage(k.phone_normalized, pesan);
        if (kirim.success) {
            hasil.waTerkirim++;
            await supabase.from("wa_marketing_contacts").update({ last_outbound_at: new Date().toISOString() }).eq("id", k.id);
            await supabase.from("wa_marketing_messages").insert([{
                contact_id: k.id,
                direction: "outbound",
                message_type: "text",
                body: potong(pesan, 900),
                status: "sent",
                metadata: { sumber: "notifikasi-berita" }
            }]);
        } else {
            hasil.waGagal++;
        }
        await jeda(JEDA_KIRIM_WA_MS);
    }

    // ── Email ──
    const denganEmail = daftarKontak.filter((k) => k.email);
    let hitungEmail = 0;
    for (const k of denganEmail) {
        if (hitungEmail >= MAKS_EMAIL_PER_SIKLUS) break;
        hitungEmail++;
        if (dryRun) { hasil.emailTerkirim++; continue; }
        const r = await sendNewsDigestEmail(k.email, { name: k.display_name, articles: artikelUntukPesan, totalBaru: jumlah });
        if (r.success) hasil.emailTerkirim++;
        else hasil.emailGagal++;
        await jeda(JEDA_KIRIM_EMAIL_MS);
    }

    if (!dryRun) store.catatDigest(sekarang.toISOString());
    return hasil;
}

/* ═══════════════════════════════════════════════════════════════════════
   PINTU MASUK
   ═══════════════════════════════════════════════════════════════════════ */

/**
 * Satu siklus notifikasi berita. Aman dipanggil berkali-kali.
 * @param {{ paksa?: boolean, dryRun?: boolean }} opsi
 */
async function kirimNotifikasiBerita({ paksa = false, dryRun = false } = {}) {
    if (_sedangJalan) return { dilewati: "siklus sebelumnya masih berjalan" };
    _sedangJalan = true;
    try {
        const sekarang = new Date();
        const push = await kirimPush({ sekarang, paksa, dryRun });
        const digest = await kirimDigest({ sekarang, paksa, dryRun });
        return { push, digest };
    } finally {
        _sedangJalan = false;
    }
}

module.exports = { kirimNotifikasiBerita, _kirimPush: kirimPush, _kirimDigest: kirimDigest };
