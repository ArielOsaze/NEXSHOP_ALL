"use strict";

/**
 * waOwnerCommands.js — perintah admin lewat WhatsApp.
 *
 * Pesan masuk dari nomor pemilik (waapi_target_number di dashboard) yang
 * diawali "/" tidak disimpan sebagai chat biasa saja, tetapi dijawab dengan
 * data operasional toko: pesanan, laporan, pelanggan, katalog, promo,
 * rating, hingga status gateway.
 *
 * Batas akses: hanya PERCAKAPAN yang lolos autentikasi gateway (X-API-Key
 * runtime) yang sampai ke sini, DAN pengirim harus nomor pemilik yang
 * dikonfigurasi. Nomor lain yang mengetik "/..." diabaikan.
 */

const supabase = require("../config/db");
const tokovoucher = require("../config/tokovoucher");
const { getWaApiConfig } = require("../config/settings");
const { sendUserSecurityWhatsApp, sendWhatsAppInteractive } = require("./userWhatsAppService");
const { stripNonOperationalOrders } = require("../utils/orderMode");
const { isMissingOrderModeColumn } = require("./orderModeService");
const { normalizePhoneNumber, toFonntePhone } = require("../utils/phoneNumber");

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const SUCCESS_ORDER_STATUS = "paid";
const SUCCESS_TOPUP_STATUS = "sukses";
const MAX_LIST = 10;

const STATUS_LABEL = {
    pending: "MENUNGGU",
    processing: "DIPROSES",
    paid: "DIBAYAR",
    sukses: "SUKSES",
    success: "SUKSES",
    failed: "GAGAL",
    gagal: "GAGAL",
    cancelled: "BATAL",
    refunded: "REFUND",
    refund: "REFUND"
};

// Kata kunci yang diterima /status → pasangan status di kedua tabel.
const STATUS_FILTER = {
    pending: { label: "Menunggu", orders: ["pending"], topups: ["pending"] },
    diproses: { label: "Diproses", orders: ["processing"], topups: ["processing"] },
    sukses: { label: "Sukses", orders: ["paid"], topups: ["sukses", "success"] },
    gagal: { label: "Gagal", orders: ["failed", "gagal"], topups: ["failed", "gagal"] },
    batal: { label: "Batal", orders: ["cancelled"], topups: ["cancelled"] },
    refund: { label: "Refund", orders: ["refunded", "refund"], topups: ["refunded", "refund"] }
};

const STATUS_ALIAS = {
    menunggu: "pending",
    tunggu: "pending",
    proses: "diproses",
    processing: "diproses",
    paid: "sukses",
    success: "sukses",
    failed: "gagal",
    cancel: "batal",
    cancelled: "batal",
    canceled: "batal",
    refunded: "refund"
};

function labelStatus(status) {
    return STATUS_LABEL[String(status || "").toLowerCase()] || String(status || "-").toUpperCase();
}

function rupiah(value) {
    return "Rp" + Number(value || 0).toLocaleString("id-ID");
}

function wibDate(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return new Date(d.getTime() + WIB_OFFSET_MS);
}

function jamWib(iso) {
    const d = wibDate(iso);
    return d ? d.toISOString().slice(11, 16) : "--:--";
}

function tglWib(iso) {
    const d = wibDate(iso);
    return d ? `${String(d.getUTCDate()).padStart(2, "0")} ${BULAN[d.getUTCMonth()]}` : "-";
}

function waktuPendek(iso) {
    if (!iso) return "-";
    const nowWib = new Date(Date.now() + WIB_OFFSET_MS);
    const d = wibDate(iso);
    if (!d) return "-";
    const samaHari = d.toISOString().slice(0, 10) === nowWib.toISOString().slice(0, 10);
    return samaHari ? `${jamWib(iso)} WIB` : `${tglWib(iso)} ${jamWib(iso)}`;
}

function umurMenit(iso) {
    const t = new Date(iso).getTime();
    if (!Number.isFinite(t)) return "-";
    const menit = Math.max(0, Math.floor((Date.now() - t) / 60000));
    if (menit < 60) return `${menit} menit`;
    const jam = Math.floor(menit / 60);
    if (jam < 24) return `${jam} jam ${menit % 60} menit`;
    return `${Math.floor(jam / 24)} hari`;
}

function namaProdukOrder(order) {
    const items = Array.isArray(order.items) ? order.items : [];
    const nama = items.map((item) => item?.name || item?.nama || item?.id || "").filter(Boolean).join(", ");
    return (nama || "Pesanan").slice(0, 70);
}

function namaProdukTopup(topup) {
    return String(topup.nama_produk || topup.kode_produk || "Pesanan").slice(0, 70);
}

// Sembilan digit terakhir cukup membedakan nomor tanpa bergantung pada
// awalan 08/62/+62 yang disimpan berbeda-beda per tabel.
function nomorEkor(value) {
    const digit = String(value || "").replace(/\D/g, "");
    return digit.length >= 8 ? digit.slice(-9) : "";
}

function limitArg(arg, fallback = 5, maks = MAX_LIST) {
    return Math.min(Math.max(parseInt(arg, 10) || fallback, 1), maks);
}

async function queryOrders({ since, statuses, limit = 20, columns, emailLike, phoneLike } = {}) {
    const base = columns || "id, recipient_name, recipient_email, recipient_phone, items, total, status, payment_method, created_at";
    const build = (withMode) => {
        let q = supabase
            .from("orders")
            .select(base + (withMode ? ", order_mode" : ""))
            .order("created_at", { ascending: false })
            .limit(limit);
        if (statuses && statuses.length) q = q.in("status", statuses);
        if (since) q = q.gte("created_at", since);
        if (emailLike) q = q.ilike("recipient_email", `%${emailLike}%`);
        if (phoneLike) q = q.ilike("recipient_phone", `%${phoneLike}%`);
        return q;
    };
    let result = await build(true);
    if (result.error && isMissingOrderModeColumn(result.error)) result = await build(false);
    if (result.error) throw result.error;
    return stripNonOperationalOrders(result.data);
}

async function queryTopupOrders({ since, statuses, limit = 20, columns, emailLike, phoneLike } = {}) {
    const base = columns || "id, nama_produk, kode_produk, tujuan, server_id, recipient_phone, recipient_email, harga, status, payment_method, created_at";
    const build = (withMode) => {
        let q = supabase
            .from("topup_orders")
            .select(base + (withMode ? ", order_mode" : ""))
            .order("created_at", { ascending: false })
            .limit(limit);
        if (statuses && statuses.length) q = q.in("status", statuses);
        if (since) q = q.gte("created_at", since);
        if (emailLike) q = q.ilike("recipient_email", `%${emailLike}%`);
        if (phoneLike) q = q.or(`recipient_phone.ilike.%${phoneLike}%,tujuan.ilike.%${phoneLike}%`);
        return q;
    };
    let result = await build(true);
    if (result.error && isMissingOrderModeColumn(result.error)) result = await build(false);
    if (result.error) throw result.error;
    return stripNonOperationalOrders(result.data);
}

async function fetchOrders({ limit, statuses } = {}) {
    return queryOrders({ limit: limit || 20, statuses });
}

async function fetchTopupOrders({ limit, statuses, since } = {}) {
    return queryTopupOrders({ limit: limit || 20, statuses, since });
}

async function fetchOrdersSince(since) {
    return queryOrders({ since, limit: 1000 });
}

function gabungTerbaru(orders, topups) {
    const rows = [
        ...orders.map((o) => ({
            id: o.id,
            produk: namaProdukOrder(o),
            tujuan: o.recipient_name || "",
            total: o.total,
            status: o.status,
            method: o.payment_method,
            created: o.created_at
        })),
        ...topups.map((t) => ({
            id: t.id,
            produk: namaProdukTopup(t),
            tujuan: t.tujuan || t.recipient_phone || "",
            total: t.harga,
            status: t.status,
            method: t.payment_method,
            created: t.created_at
        }))
    ];
    return rows.sort((a, b) => new Date(b.created || 0) - new Date(a.created || 0));
}

function formatDaftar(rows, shown) {
    return rows.slice(0, shown).map((row, index) => {
        const metode = row.method ? ` • ${String(row.method).toUpperCase()}` : "";
        const tujuan = row.tujuan ? ` • ${row.tujuan}` : "";
        return `${index + 1}. [${labelStatus(row.status)}] ${row.produk}\n`
            + `   ${rupiah(row.total)}${metode}${tujuan}\n`
            + `   ${row.id} • ${waktuPendek(row.created)}`;
    }).join("\n");
}

function startOfDayWibIso(daysAgo = 0) {
    const wib = new Date(Date.now() + WIB_OFFSET_MS);
    const midnightUtc = Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate() - daysAgo) - WIB_OFFSET_MS;
    return new Date(midnightUtc).toISOString();
}

function startOfMonthWibIso() {
    const wib = new Date(Date.now() + WIB_OFFSET_MS);
    const firstUtc = Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), 1) - WIB_OFFSET_MS;
    return new Date(firstUtc).toISOString();
}

function ringkasRentang(label, orders, topups) {
    const semua = [
        ...orders.map((o) => ({ status: o.status, total: o.total })),
        ...topups.map((t) => ({ status: t.status, total: t.harga }))
    ];
    const hitung = (predikat) => semua.filter(predikat).length;
    const sukses = semua.filter((row) => row.status === SUCCESS_ORDER_STATUS || row.status === SUCCESS_TOPUP_STATUS);
    const omzet = sukses.reduce((jumlah, row) => jumlah + Number(row.total || 0), 0);

    return [
        `*${label}* (WIB)`,
        "",
        `Pesanan masuk: ${semua.length}`,
        `Sukses: ${sukses.length} • Omzet ${rupiah(omzet)}`,
        `Menunggu bayar: ${hitung((row) => row.status === "pending")}`,
        `Sedang diproses: ${hitung((row) => row.status === "processing")}`,
        `Gagal/batal: ${hitung((row) => ["failed", "gagal", "cancelled"].includes(row.status))}`
    ].join("\n");
}

async function cariUser(identitas) {
    const q = String(identitas || "").trim();
    if (!q) return null;
    const ekor = nomorEkor(q);
    let query = supabase
        .from("users")
        .select("id, fullname, email, phone, phone_normalized, balance, role, is_blacklisted, reseller_status, reseller_tier, created_at")
        .limit(1);
    if (q.includes("@")) {
        query = query.ilike("email", `%${q}%`);
    } else if (ekor) {
        query = query.or(`phone.ilike.%${ekor}%,phone_normalized.ilike.%${ekor}%`);
    } else {
        query = query.ilike("fullname", `%${q}%`);
    }
    const { data, error } = await query;
    if (error) throw error;
    return (data && data[0]) || null;
}

function menuTeks() {
    return [
        "*Perintah Admin NexShop*",
        "",
        "[PESANAN]",
        "/terbaru [n] — pesanan terbaru (maks 10)",
        "/pending — pesanan yang belum selesai",
        "/status <pending|diproses|sukses|gagal|batal|refund>",
        "/telat — pending lebih dari 30 menit",
        "/cari <ID> — detail satu pesanan",
        "/carihp <nomor> — pesanan per nomor HP",
        "",
        "[LAPORAN]",
        "/hari — ringkasan hari ini",
        "/minggu — 7 hari terakhir",
        "/bulan — bulan berjalan",
        "/terlaris [n] — produk terlaris 30 hari",
        "/topspender [n] — pembeli teratas 30 hari",
        "",
        "[PELANGGAN]",
        "/cariuser <email|nama|HP>",
        "/riwayat <email|HP> — pesanan terakhir pelanggan",
        "/pengguna — statistik pengguna",
        "",
        "[KATALOG & SALDO]",
        "/produk <kata kunci> — cari produk & harga",
        "/katalog — jumlah produk aktif",
        "/saldo — saldo TokoVoucher",
        "/promo — promo aktif",
        "/rating — rating pelanggan",
        "",
        "[SISTEM]",
        "/wa — status gateway WhatsApp",
        "/menu — daftar ini",
        "",
        "Contoh: /terbaru 3 atau /cari NX1A2B3C"
    ].join("\n");
}

/**
 * Menu klik (native flow list + quick reply). WhatsApp membatasi satu list
 * maksimal 10 baris, jadi menu dibuat dua tingkat: kategori di menu utama,
 * lalu aksi detail di submenu. Baris mengirim ID berupa perintah sehingga
 * gateway cukup meneruskannya seperti chat biasa.
 */
const MENU_SUBMENU = {
    pesanan: {
        judul: "Pesanan",
        intro: "Semua aksi pesanan ada di sini.",
        rows: [
            { id: "/terbaru 5", title: "Pesanan terbaru", description: "5 transaksi terakhir" },
            { id: "/pending", title: "Belum selesai", description: "Menunggu & diproses" },
            { id: "/telat", title: "Pending telat", description: "Lebih dari 30 menit" },
            { id: "/status sukses", title: "Status: sukses", description: "Pesanan berhasil" },
            { id: "/status gagal", title: "Status: gagal", description: "Pesanan gagal/batal" },
            { id: "/status pending", title: "Status: menunggu", description: "Pesanan belum dibayar" },
            { id: "/cari", title: "Cari pesanan", description: "Ketik: /cari <ID pesanan>" },
            { id: "/carihp", title: "Cari per nomor HP", description: "Ketik: /carihp <nomor>" },
            { id: "/menu", title: "‹ Menu utama", description: "Kembali ke menu awal" }
        ]
    },
    laporan: {
        judul: "Laporan",
        intro: "Rekap penjualan dan performa toko.",
        rows: [
            { id: "/hari", title: "Ringkasan hari ini", description: "Omzet & pesanan hari ini" },
            { id: "/minggu", title: "7 hari terakhir", description: "Rekap seminggu" },
            { id: "/bulan", title: "Bulan berjalan", description: "Rekap bulan ini" },
            { id: "/terlaris 5", title: "Produk terlaris", description: "Top 5 produk 30 hari" },
            { id: "/topspender 5", title: "Pembeli teratas", description: "Top 5 pembeli 30 hari" },
            { id: "/menu", title: "‹ Menu utama", description: "Kembali ke menu awal" }
        ]
    },
    pelanggan: {
        judul: "Pelanggan",
        intro: "Statistik dan pencarian pelanggan.",
        rows: [
            { id: "/pengguna", title: "Statistik pengguna", description: "Total & pengguna baru" },
            { id: "/cariuser", title: "Cari pelanggan", description: "Ketik: /cariuser <email/HP>" },
            { id: "/riwayat", title: "Riwayat pelanggan", description: "Ketik: /riwayat <email/HP>" },
            { id: "/menu", title: "‹ Menu utama", description: "Kembali ke menu awal" }
        ]
    },
    katalog: {
        judul: "Katalog & Saldo",
        intro: "Produk, saldo supplier, promo, dan rating.",
        rows: [
            { id: "/produk", title: "Cari produk", description: "Ketik: /produk <kata kunci>" },
            { id: "/katalog", title: "Ringkasan katalog", description: "Jumlah produk aktif" },
            { id: "/saldo", title: "Saldo TokoVoucher", description: "Cek saldo supplier" },
            { id: "/promo", title: "Promo aktif", description: "Voucher berjalan" },
            { id: "/rating", title: "Rating pelanggan", description: "Ulasan terbaru" },
            { id: "/menu", title: "‹ Menu utama", description: "Kembali ke menu awal" }
        ]
    },
    sistem: {
        judul: "Sistem",
        intro: "Status layanan pendukung toko.",
        rows: [
            { id: "/wa", title: "Status gateway WA", description: "Koneksi WhatsApp bot" },
            { id: "/menu", title: "‹ Menu utama", description: "Kembali ke menu awal" }
        ]
    }
};

function menuInteraktif(grup, bodyOverride) {
    const intro = String(bodyOverride || "").trim();
    const sub = MENU_SUBMENU[String(grup || "").toLowerCase().trim()];

    if (sub) {
        return {
            header: `NexShop • ${sub.judul}`,
            body: intro || sub.intro,
            footer: "Balasan otomatis NexShop",
            buttonText: "Pilih Aksi",
            sections: [{ title: sub.judul, rows: sub.rows }],
            quickReplies: [
                { id: "/menu", label: "Menu utama" },
                { id: "/wa", label: "Status WA" }
            ]
        };
    }

    return {
        header: "NexShop • Admin",
        body: intro || "Halo Bos! Pilih menu lewat tombol di bawah — tidak perlu ketik ulang. Command manual tetap bisa, contoh /terbaru 5.",
        footer: "Balasan otomatis NexShop",
        buttonText: "Buka Menu",
        sections: [
            {
                title: "Populer",
                rows: [
                    { id: "/terbaru 5", title: "Pesanan terbaru", description: "5 transaksi terakhir" },
                    { id: "/pending", title: "Belum selesai", description: "Menunggu & diproses" },
                    { id: "/hari", title: "Ringkasan hari ini", description: "Omzet & pesanan hari ini" }
                ]
            },
            {
                title: "Kategori",
                rows: [
                    { id: "/menu pesanan", title: "Pesanan lainnya", description: "Status, telat, cari pesanan" },
                    { id: "/menu laporan", title: "Laporan & omzet", description: "Mingguan, bulanan, terlaris" },
                    { id: "/menu pelanggan", title: "Pelanggan", description: "Statistik, cari, riwayat" },
                    { id: "/menu katalog", title: "Katalog & saldo", description: "Produk, saldo, promo, rating" },
                    { id: "/menu sistem", title: "Sistem", description: "Status gateway WhatsApp" }
                ]
            }
        ],
        quickReplies: [
            { id: "/telat", label: "Pesanan telat" },
            { id: "/wa", label: "Status WA" }
        ]
    };
}

async function jawabTerbaru(arg) {
    const n = limitArg(arg, 5);
    const [orders, topups] = await Promise.all([
        fetchOrders({ limit: 20 }),
        fetchTopupOrders({ limit: 20 })
    ]);
    const rows = gabungTerbaru(orders, topups);
    if (!rows.length) return "Belum ada pesanan tercatat.";
    return `*Pesanan Terbaru*\n\n${formatDaftar(rows, n)}`;
}

async function jawabPending() {
    const [orders, topups] = await Promise.all([
        fetchOrders({ limit: 20, statuses: ["pending"] }),
        fetchTopupOrders({ limit: 20, statuses: ["pending", "processing"] })
    ]);
    const rows = gabungTerbaru(orders, topups);
    if (!rows.length) return "Tidak ada pesanan yang menunggu atau sedang diproses.";
    return `*Pesanan Belum Selesai* (${rows.length} total)\n\n${formatDaftar(rows, MAX_LIST)}`;
}

async function jawabStatus(arg) {
    const kunci = String(arg || "").toLowerCase().trim();
    const jenis = STATUS_FILTER[STATUS_ALIAS[kunci] || kunci];
    if (!jenis) {
        return "Format: /status <pending|diproses|sukses|gagal|batal|refund>\nContoh: /status sukses";
    }
    const [orders, topups] = await Promise.all([
        queryOrders({ statuses: jenis.orders, limit: 20 }),
        queryTopupOrders({ statuses: jenis.topups, limit: 20 })
    ]);
    const rows = gabungTerbaru(orders, topups);
    if (!rows.length) return `Tidak ada pesanan berstatus ${jenis.label.toLowerCase()}.`;
    return `*Pesanan ${jenis.label}* (${rows.length} terbaru)\n\n${formatDaftar(rows, MAX_LIST)}`;
}

async function jawabTelat() {
    const [orders, topups] = await Promise.all([
        queryOrders({ statuses: ["pending"], limit: 100 }),
        queryTopupOrders({ statuses: ["pending"], limit: 100 })
    ]);
    const batas = Date.now() - 30 * 60000;
    const rows = gabungTerbaru(orders, topups)
        .filter((row) => new Date(row.created || 0).getTime() < batas)
        .sort((a, b) => new Date(a.created || 0) - new Date(b.created || 0));
    if (!rows.length) return "Tidak ada pesanan pending lebih dari 30 menit.";
    return `*Pending > 30 Menit* (${rows.length})\n\n` + rows.slice(0, MAX_LIST).map((row, index) => {
        const tujuan = row.tujuan ? ` • ${row.tujuan}` : "";
        return `${index + 1}. ${row.produk}\n   ${rupiah(row.total)}${tujuan} • ${umurMenit(row.created)}\n   ${row.id}`;
    }).join("\n");
}

async function jawabRingkasanHari() {
    const sejak = startOfDayWibIso(0);
    const [orders, topups] = await Promise.all([
        fetchOrdersSince(sejak),
        fetchTopupOrders({ limit: 1000, since: sejak })
    ]);
    return ringkasRentang("Ringkasan Hari Ini", orders, topups);
}

async function jawabMinggu() {
    const sejak = startOfDayWibIso(6);
    const [orders, topups] = await Promise.all([
        fetchOrdersSince(sejak),
        fetchTopupOrders({ limit: 1000, since: sejak })
    ]);
    return ringkasRentang("Ringkasan 7 Hari Terakhir", orders, topups);
}

async function jawabBulan() {
    const sejak = startOfMonthWibIso();
    const [orders, topups] = await Promise.all([
        fetchOrdersSince(sejak),
        fetchTopupOrders({ limit: 1000, since: sejak })
    ]);
    return ringkasRentang("Ringkasan Bulan Ini", orders, topups);
}

async function ambilPenjualanSukses(since) {
    return Promise.all([
        queryOrders({ since, statuses: ["paid"], limit: 1000 }),
        queryTopupOrders({ since, statuses: ["sukses", "success"], limit: 1000 })
    ]);
}

async function jawabTerlaris(arg) {
    const n = limitArg(arg, 5);
    const agregat = ([orders, topups]) => {
        const map = new Map();
        const tambah = (nama, qty, omzet) => {
            const key = nama.slice(0, 70);
            const row = map.get(key) || { nama: key, qty: 0, omzet: 0 };
            row.qty += qty;
            row.omzet += omzet;
            map.set(key, row);
        };
        for (const order of orders) {
            for (const item of Array.isArray(order.items) ? order.items : []) {
                const qty = Number(item?.qty || item?.quantity || 1) || 1;
                tambah(String(item?.name || item?.nama || item?.id || "Produk"), qty, Number(item?.price || 0) * qty);
            }
        }
        for (const topup of topups) {
            tambah(namaProdukTopup(topup), 1, Number(topup.harga || 0));
        }
        return [...map.values()].sort((a, b) => b.qty - a.qty || b.omzet - a.omzet).slice(0, n);
    };
    // Toko ini kerap kosong transaksi baru; data terakhir tetap berguna.
    let label = "30 Hari";
    let rows = agregat(await ambilPenjualanSukses(startOfDayWibIso(29)));
    if (!rows.length) {
        label = "Semua Data";
        rows = agregat(await ambilPenjualanSukses());
    }
    if (!rows.length) return "Belum ada penjualan sukses untuk dihitung.";
    return `*Produk Terlaris ${label}*\n\n` + rows.map((row, index) =>
        `${index + 1}. ${row.nama}\n   ${row.qty}x • ${rupiah(row.omzet)}`
    ).join("\n");
}

async function jawabTopSpender(arg) {
    const n = limitArg(arg, 5);
    const agregat = ([orders, topups]) => {
        const map = new Map();
        const tambah = (row) => {
            const email = String(row.recipient_email || "").trim().toLowerCase();
            const key = email || nomorEkor(row.recipient_phone) || String(row.recipient_name || "").trim().toLowerCase();
            if (!key) return;
            const nama = String(row.recipient_name || "").trim() || email || "Tanpa nama";
            const entry = map.get(key) || { nama, total: 0, jumlah: 0 };
            entry.total += Number(row.total ?? row.harga ?? 0);
            entry.jumlah += 1;
            map.set(key, entry);
        };
        orders.forEach(tambah);
        topups.forEach(tambah);
        return [...map.values()].sort((a, b) => b.total - a.total).slice(0, n);
    };
    let label = "30 Hari";
    let rows = agregat(await ambilPenjualanSukses(startOfDayWibIso(29)));
    if (!rows.length) {
        label = "Semua Data";
        rows = agregat(await ambilPenjualanSukses());
    }
    if (!rows.length) return "Belum ada pembeli dengan transaksi sukses.";
    return `*Top Pembeli ${label}*\n\n` + rows.map((row, index) =>
        `${index + 1}. ${row.nama}\n   ${rupiah(row.total)} • ${row.jumlah} pesanan`
    ).join("\n");
}

async function jawabRefund() {
    const [orders, topups] = await Promise.all([
        queryOrders({ statuses: ["refunded", "refund"], limit: 20 }),
        queryTopupOrders({ statuses: ["refunded", "refund"], limit: 20 })
    ]);
    const rows = gabungTerbaru(orders, topups);
    if (!rows.length) return "Tidak ada pesanan refund.";
    return `*Pesanan Refund* (${rows.length} terbaru)\n\n${formatDaftar(rows, MAX_LIST)}`;
}

async function jawabCariHp(arg) {
    const ekor = nomorEkor(arg);
    if (!ekor) return "Format: /carihp <nomor HP>\nContoh: /carihp 087792634063";
    const [orders, topups] = await Promise.all([
        queryOrders({ phoneLike: ekor, limit: 20 }),
        queryTopupOrders({ phoneLike: ekor, limit: 20 })
    ]);
    const rows = gabungTerbaru(orders, topups);
    if (!rows.length) return `Tidak ada pesanan dengan nomor berakhiran ${ekor}.`;
    return `*Pesanan Nomor ...${ekor}*\n\n${formatDaftar(rows, 5)}`;
}

async function jawabCariUser(arg) {
    const identitas = String(arg || "").trim();
    if (!identitas) return "Format: /cariuser <email|nama|HP>\nContoh: /cariuser ariel@contoh.com";
    const user = await cariUser(identitas);
    if (!user) return `Pelanggan "${identitas}" tidak ditemukan.`;
    const reseller = user.reseller_status ? `Ya${user.reseller_tier ? ` (${user.reseller_tier})` : ""}` : "Tidak";
    const tahunGabung = wibDate(user.created_at)?.getUTCFullYear();
    return [
        "*Profil Pelanggan*",
        `Nama: ${user.fullname || "-"}`,
        `Email: ${user.email || "-"}`,
        `HP: ${user.phone || user.phone_normalized || "-"}`,
        `Saldo: ${rupiah(user.balance)}`,
        `Bergabung: ${tglWib(user.created_at)}${tahunGabung ? ` ${tahunGabung}` : ""}`,
        `Role: ${user.role || "user"}`,
        `Reseller: ${reseller}`,
        `Blacklist: ${user.is_blacklisted ? "YA" : "tidak"}`
    ].join("\n");
}

async function jawabRiwayat(arg) {
    const identitas = String(arg || "").trim();
    if (!identitas) return "Format: /riwayat <email|HP>\nContoh: /riwayat ariel@contoh.com";
    const user = await cariUser(identitas);
    const email = identitas.includes("@") ? identitas : (user?.email || "");
    const ekor = email ? "" : nomorEkor(identitas);
    if (!email && !ekor) {
        return "Masukkan email atau nomor HP yang jelas.\nContoh: /riwayat 087792634063";
    }
    const filter = email ? { emailLike: email } : { phoneLike: ekor };
    const [orders, topups] = await Promise.all([
        queryOrders({ ...filter, limit: 20 }),
        queryTopupOrders({ ...filter, limit: 20 })
    ]);
    const rows = gabungTerbaru(orders, topups);
    if (!rows.length) return `Tidak ada pesanan untuk ${user?.fullname || identitas}.`;
    const judul = user?.fullname ? `${user.fullname}` : identitas;
    return `*Riwayat ${judul}*\n\n${formatDaftar(rows, 5)}`;
}

async function jawabPengguna() {
    const totalUsers = () => supabase.from("users").select("id", { count: "exact", head: true });
    const [total, hariIni, tujuhHari, reseller, blacklist] = await Promise.all([
        totalUsers(),
        totalUsers().gte("created_at", startOfDayWibIso(0)),
        totalUsers().gte("created_at", startOfDayWibIso(6)),
        totalUsers().not("reseller_status", "is", null),
        totalUsers().eq("is_blacklisted", true)
    ]);
    return [
        "*Statistik Pengguna*",
        "",
        `Total pengguna: ${total.count ?? 0}`,
        `Daftar hari ini: ${hariIni.count ?? 0}`,
        `Daftar 7 hari: ${tujuhHari.count ?? 0}`,
        `Reseller: ${reseller.count ?? 0}`,
        `Blacklist: ${blacklist.count ?? 0}`
    ].join("\n");
}

async function jawabProduk(arg) {
    const q = String(arg || "").trim();
    if (!q) return "Format: /produk <kata kunci>\nContoh: /produk netflix";
    const [toko, topup] = await Promise.all([
        supabase.from("products").select("id, name, price, is_active").ilike("name", `%${q}%`).limit(8),
        supabase.from("topup_products").select("kode_produk, nama, harga_jual, is_active").ilike("nama", `%${q}%`).limit(5)
    ]);
    const barisToko = (toko.data || []).map((p, i) =>
        `${i + 1}. ${p.name} — ${rupiah(p.price)}${p.is_active === false ? " (nonaktif)" : ""}`
    );
    const barisTopup = (topup.data || []).map((p, i) =>
        `${i + 1}. ${p.nama} — ${rupiah(p.harga_jual)} (${p.kode_produk})${p.is_active === false ? " nonaktif" : ""}`
    );
    if (!barisToko.length && !barisTopup.length) return `Tidak ada produk cocok dengan "${q}".`;
    return [
        barisToko.length ? "*Produk Toko*\n" + barisToko.join("\n") : null,
        barisTopup.length ? "*Katalog Topup*\n" + barisTopup.join("\n") : null
    ].filter(Boolean).join("\n\n");
}

async function jawabKatalog() {
    const hitung = (query) => query;
    const [tokoTotal, tokoAktif, topupTotal, topupAktif] = await Promise.all([
        hitung(supabase.from("products").select("id", { count: "exact", head: true })),
        hitung(supabase.from("products").select("id", { count: "exact", head: true }).or("is_active.eq.true,is_active.is.null")),
        hitung(supabase.from("topup_products").select("id", { count: "exact", head: true })),
        hitung(supabase.from("topup_products").select("id", { count: "exact", head: true }).eq("is_active", true))
    ]);
    return [
        "*Ringkasan Katalog*",
        "",
        `Produk toko: ${tokoTotal.count ?? 0} (aktif ${tokoAktif.count ?? 0})`,
        `Produk topup: ${topupTotal.count ?? 0} (aktif ${topupAktif.count ?? 0})`
    ].join("\n");
}

async function jawabSaldo() {
    try {
        const hasil = await tokovoucher.checkBalance();
        const kandidat = [hasil?.data?.saldo, hasil?.saldo, hasil?.data?.sisa_saldo]
            .map((value) => Number(value))
            .find((value) => Number.isFinite(value));
        if (kandidat === undefined) {
            const pesan = hasil?.error_msg || hasil?.message || "respons tidak dikenali";
            return `*Saldo TokoVoucher*\nTidak tersedia: ${pesan}`;
        }
        return `*Saldo TokoVoucher*\n${rupiah(kandidat)}`;
    } catch (error) {
        return `*Saldo TokoVoucher*\nGagal cek saldo: ${error.message}`;
    }
}

async function jawabPromo() {
    const { data, error } = await supabase
        .from("promo_codes")
        .select("code, description, discount_type, discount_value, max_discount, min_purchase, used_count, max_uses, expires_at")
        .eq("is_active", true)
        .limit(20);
    if (error) return `Gagal membaca promo: ${error.message}`;
    const sekarang = Date.now();
    const aktif = (data || [])
        .filter((promo) => !promo.expires_at || new Date(promo.expires_at).getTime() > sekarang)
        .slice(0, MAX_LIST);
    if (!aktif.length) return "Tidak ada promo aktif.";
    return "*Promo Aktif*\n\n" + aktif.map((promo, index) => {
        const tipe = String(promo.discount_type || "").toLowerCase();
        const nilai = tipe.includes("percent")
            ? `${Number(promo.discount_value || 0)}%${promo.max_discount ? ` (maks ${rupiah(promo.max_discount)})` : ""}`
            : rupiah(promo.discount_value);
        const kuota = promo.max_uses ? `${promo.used_count || 0}/${promo.max_uses}` : "tanpa batas";
        const berlaku = promo.expires_at ? `s.d. ${tglWib(promo.expires_at)}` : "tanpa batas waktu";
        return `${index + 1}. ${promo.code} — potongan ${nilai}\n   Min ${rupiah(promo.min_purchase)} • kuota ${kuota} • ${berlaku}`;
    }).join("\n");
}

async function jawabRating() {
    const [topupRating, orderRating] = await Promise.all([
        supabase.from("topup_ratings").select("score, comment, display_name, show_name, created_at").order("created_at", { ascending: false }).limit(100),
        supabase.from("order_ratings").select("score, comment, show_name, created_at").order("created_at", { ascending: false }).limit(100)
    ]);
    if (topupRating.error && orderRating.error) {
        return `Gagal membaca rating: ${(topupRating.error || orderRating.error).message}`;
    }
    const semua = [
        ...(topupRating.data || []).map((r) => ({ ...r, nama: r.show_name ? r.display_name : "" })),
        ...(orderRating.data || []).map((r) => ({ ...r, nama: "" }))
    ].filter((r) => Number.isFinite(Number(r.score)));
    if (!semua.length) return "Belum ada rating pelanggan.";
    const rata = semua.reduce((jumlah, r) => jumlah + Number(r.score), 0) / semua.length;
    semua.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const terbaru = semua.slice(0, 3).map((r) => {
        const komentar = String(r.comment || "").replace(/\s+/g, " ").trim().slice(0, 60);
        const nama = r.nama || "Anonim";
        return `- ${nama}: ${Number(r.score)}/5${komentar ? ` — "${komentar}"` : ""} • ${tglWib(r.created_at)}`;
    });
    return [
        "*Rating Pelanggan*",
        "",
        `Rata-rata: ${rata.toFixed(2)}/5 dari ${semua.length} rating`,
        "",
        ...terbaru
    ].join("\n");
}

async function jawabWa() {
    const cfg = await getWaApiConfig({ fresh: true });
    if (!cfg.url || !cfg.key) return "*Gateway WhatsApp*\nBelum dikonfigurasi.";
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
        const res = await fetch(`${cfg.url}/health`, {
            headers: { "X-API-Key": cfg.key },
            signal: controller.signal
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return `*Gateway WhatsApp*\nGagal: HTTP ${res.status}`;
        const status = data.waConnected ? "terhubung" : "tidak terhubung";
        const qr = data.qrAvailable ? "\nQR tersedia — perlu scan ulang." : "";
        return `*Gateway WhatsApp*\nStatus: ${status} (${data.state || "?"})${qr}`;
    } catch (error) {
        return `*Gateway WhatsApp*\nTidak bisa dihubungi${error.name === "AbortError" ? " (timeout)" : ""}.`;
    } finally {
        clearTimeout(timer);
    }
}

async function jawabCari(arg) {
    const kode = String(arg || "").trim();
    if (!kode) return "Format: /cari <ID pesanan>\nContoh: /cari NX1A2B3C";
    const cari = (tabel, kolom) => supabase
        .from(tabel)
        .select(kolom)
        .ilike("id", kode)
        .limit(1)
        .maybeSingle();

    const [order, topup] = await Promise.all([
        cari("orders", "id, recipient_name, recipient_phone, items, total, status, payment_method, created_at, paid_at, order_mode"),
        cari("topup_orders", "id, nama_produk, tujuan, server_id, recipient_phone, harga, status, payment_method, created_at, order_mode")
    ]);

    if (order.data) {
        const o = order.data;
        return [
            "*Detail Pesanan*",
            `ID: ${o.id}`,
            `Status: ${labelStatus(o.status)}`,
            `Produk: ${namaProdukOrder(o)}`,
            `Total: ${rupiah(o.total)}`,
            `Metode: ${o.payment_method || "-"}`,
            `Pemesan: ${o.recipient_name || "-"}${o.recipient_phone ? ` (${o.recipient_phone})` : ""}`,
            `Dibuat: ${tglWib(o.created_at)} ${jamWib(o.created_at)} WIB`,
            o.paid_at ? `Dibayar: ${tglWib(o.paid_at)} ${jamWib(o.paid_at)} WIB` : null
        ].filter(Boolean).join("\n");
    }
    if (topup.data) {
        const t = topup.data;
        return [
            "*Detail Pesanan*",
            `ID: ${t.id}`,
            `Status: ${labelStatus(t.status)}`,
            `Produk: ${namaProdukTopup(t)}`,
            `Total: ${rupiah(t.harga)}`,
            `Metode: ${t.payment_method || "-"}`,
            `Tujuan: ${t.tujuan || "-"}${t.server_id ? ` (Server ${t.server_id})` : ""}`,
            `Dibuat: ${tglWib(t.created_at)} ${jamWib(t.created_at)} WIB`
        ].filter(Boolean).join("\n");
    }
    return `Pesanan dengan ID ${kode} tidak ditemukan.`;
}

async function nomorPemilik() {
    const { targetNumber } = await getWaApiConfig({ fresh: true });
    return normalizePhoneNumber(targetNumber);
}

function parseCommand(body) {
    const teks = String(body || "").trim();
    if (!teks.startsWith("/")) return null;
    const [perintah, ...sisa] = teks.slice(1).split(/\s+/);
    return { perintah: String(perintah || "").toLowerCase(), arg: sisa.join(" ").trim() };
}

/**
 * Dipanggil dari endpoint inbound gateway. Mengembalikan { handled:true }
 * bila perintah dikenali dan balasan sudah dicoba dikirim.
 */
async function maybeHandleOwnerCommand(payload) {
    const parsed = parseCommand(payload?.body);
    if (!parsed) return { handled: false };

    const pengirim = normalizePhoneNumber(String(payload?.phone || ""));
    const pemilik = await nomorPemilik();
    if (!pengirim || !pemilik || pengirim !== pemilik) return { handled: false };

    let balasan = "";
    let pakaiMenuKlik = false;
    let menuGrup = "";
    switch (parsed.perintah) {
        case "menu":
        case "help":
        case "bantuan":
            pakaiMenuKlik = true;
            menuGrup = parsed.arg;
            break;
        case "terbaru":
        case "order":
        case "orders":
            balasan = await jawabTerbaru(parsed.arg);
            break;
        case "pending":
        case "tunggu":
            balasan = await jawabPending();
            break;
        case "status":
            balasan = await jawabStatus(parsed.arg);
            break;
        case "telat":
        case "lambat":
            balasan = await jawabTelat();
            break;
        case "hari":
        case "hariini":
        case "today":
        case "ringkasan":
        case "statistik":
        case "omzet":
            balasan = await jawabRingkasanHari();
            break;
        case "minggu":
        case "pekan":
            balasan = await jawabMinggu();
            break;
        case "bulan":
            balasan = await jawabBulan();
            break;
        case "terlaris":
        case "produkpopuler":
            balasan = await jawabTerlaris(parsed.arg);
            break;
        case "topspender":
        case "topbuyer":
            balasan = await jawabTopSpender(parsed.arg);
            break;
        case "refund":
            balasan = await jawabRefund();
            break;
        case "cari":
        case "cek":
            balasan = await jawabCari(parsed.arg);
            break;
        case "carihp":
        case "hp":
            balasan = await jawabCariHp(parsed.arg);
            break;
        case "cariuser":
        case "user":
        case "pelanggan":
            balasan = await jawabCariUser(parsed.arg);
            break;
        case "riwayat":
            balasan = await jawabRiwayat(parsed.arg);
            break;
        case "pengguna":
        case "users":
            balasan = await jawabPengguna();
            break;
        case "produk":
            balasan = await jawabProduk(parsed.arg);
            break;
        case "katalog":
            balasan = await jawabKatalog();
            break;
        case "saldo":
            balasan = await jawabSaldo();
            break;
        case "promo":
        case "voucher":
            balasan = await jawabPromo();
            break;
        case "rating":
        case "ulasan":
            balasan = await jawabRating();
            break;
        case "wa":
        case "gateway":
            balasan = await jawabWa();
            break;
        default:
            pakaiMenuKlik = true;
            balasan = `Perintah "/${parsed.perintah}" tidak dikenal.`;
    }

    try {
        let hasil;
        if (pakaiMenuKlik) {
            hasil = await sendWhatsAppInteractive(toFonntePhone(pengirim), menuInteraktif(menuGrup, balasan));
            if (hasil?.success === false) {
                console.error("Menu interaktif ditolak gateway:", hasil.reason || hasil.error || "unknown");
                hasil = await sendUserSecurityWhatsApp(toFonntePhone(pengirim), menuTeks().slice(0, 3800));
            }
        } else {
            hasil = await sendUserSecurityWhatsApp(toFonntePhone(pengirim), balasan.slice(0, 3800));
        }
        if (hasil?.success === false) {
            console.error("Balasan perintah WA ditolak gateway:", hasil.reason || hasil.error || "unknown");
        }
        return { handled: true, command: parsed.perintah, replySent: hasil?.success !== false, interactive: pakaiMenuKlik };
    } catch (error) {
        console.error("Balasan perintah WA gagal:", error.message);
        return { handled: true, command: parsed.perintah, replySent: false };
    }
}

module.exports = { maybeHandleOwnerCommand };
