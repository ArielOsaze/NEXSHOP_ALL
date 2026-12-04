"use strict";

/**
 * waOwnerCommands.js — perintah admin lewat WhatsApp.
 *
 * Pesan masuk dari nomor pemilik (waapi_target_number di dashboard) yang
 * diawali "/" tidak disimpan sebagai chat biasa saja, tetapi dijawab dengan
 * data operasional toko: pesanan terbaru, pending, ringkasan hari ini, dan
 * pencarian satu pesanan.
 *
 * Batas akses: hanya PERCAKAPAN yang lolos autentikasi gateway (X-API-Key
 * runtime) yang sampai ke sini, DAN pengirim harus nomor pemilik yang
 * dikonfigurasi. Nomor lain yang mengetik "/..." diabaikan.
 */

const supabase = require("../config/db");
const { getWaApiConfig } = require("../config/settings");
const { sendUserSecurityWhatsApp } = require("./userWhatsAppService");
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

function namaProdukOrder(order) {
    const items = Array.isArray(order.items) ? order.items : [];
    const nama = items.map((item) => item?.name || item?.nama || "").filter(Boolean).join(", ");
    return (nama || "Pesanan").slice(0, 70);
}

function namaProdukTopup(topup) {
    return String(topup.nama_produk || topup.kode_produk || "Pesanan").slice(0, 70);
}

async function fetchOrders({ limit, statuses } = {}) {
    const build = (withMode) => {
        const columns = "id, recipient_name, items, total, status, payment_method, created_at"
            + (withMode ? ", order_mode" : "");
        let query = supabase.from("orders").select(columns).order("created_at", { ascending: false }).limit(limit || 20);
        if (statuses && statuses.length) query = query.in("status", statuses);
        return query;
    };
    let result = await build(true);
    if (result.error && isMissingOrderModeColumn(result.error)) result = await build(false);
    if (result.error) throw result.error;
    return stripNonOperationalOrders(result.data);
}

async function fetchTopupOrders({ limit, statuses, since } = {}) {
    const build = (withMode) => {
        const columns = "id, nama_produk, kode_produk, tujuan, recipient_phone, harga, status, payment_method, created_at"
            + (withMode ? ", order_mode" : "");
        let query = supabase.from("topup_orders").select(columns).order("created_at", { ascending: false }).limit(limit || 20);
        if (statuses && statuses.length) query = query.in("status", statuses);
        if (since) query = query.gte("created_at", since);
        return query;
    };
    let result = await build(true);
    if (result.error && isMissingOrderModeColumn(result.error)) result = await build(false);
    if (result.error) throw result.error;
    return stripNonOperationalOrders(result.data);
}

async function fetchOrdersSince(since) {
    const build = (withMode) => {
        const columns = "id, total, status, payment_method, created_at"
            + (withMode ? ", order_mode" : "");
        return supabase.from("orders").select(columns).gte("created_at", since);
    };
    let result = await build(true);
    if (result.error && isMissingOrderModeColumn(result.error)) result = await build(false);
    if (result.error) throw result.error;
    return stripNonOperationalOrders(result.data);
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

function startOfTodayWibIso() {
    const wib = new Date(Date.now() + WIB_OFFSET_MS);
    const midnightUtc = Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate()) - WIB_OFFSET_MS;
    return new Date(midnightUtc).toISOString();
}

function menuTeks() {
    return [
        "*Perintah Admin NexShop*",
        "",
        "/terbaru [jumlah] — pesanan terbaru (maks 10)",
        "/pending — pesanan yang belum selesai",
        "/hari — ringkasan pesanan & omzet hari ini",
        "/cari <ID> — detail satu pesanan",
        "",
        "Contoh: /terbaru 3 atau /cari NX1A2B3C"
    ].join("\n");
}

async function jawabTerbaru(arg) {
    const n = Math.min(Math.max(parseInt(arg, 10) || 5, 1), MAX_LIST);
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

async function jawabRingkasanHari() {
    const sejak = startOfTodayWibIso();
    const [orders, topups] = await Promise.all([
        fetchOrdersSince(sejak),
        fetchTopupOrders({ limit: 1000, since: sejak })
    ]);
    const semua = [
        ...orders.map((o) => ({ status: o.status, total: o.total })),
        ...topups.map((t) => ({ status: t.status, total: t.harga }))
    ];
    const hitung = (predikat) => semua.filter(predikat).length;
    const sukses = semua.filter((row) => row.status === SUCCESS_ORDER_STATUS || row.status === SUCCESS_TOPUP_STATUS);
    const omzet = sukses.reduce((jumlah, row) => jumlah + Number(row.total || 0), 0);
    const menunggu = hitung((row) => row.status === "pending");
    const diproses = hitung((row) => row.status === "processing");
    const gagal = hitung((row) => ["failed", "gagal", "cancelled"].includes(row.status));

    return [
        "*Ringkasan Hari Ini* (WIB)",
        "",
        `Pesanan masuk: ${semua.length}`,
        `Sukses: ${sukses.length} • Omzet ${rupiah(omzet)}`,
        `Menunggu bayar: ${menunggu}`,
        `Sedang diproses: ${diproses}`,
        `Gagal/batal: ${gagal}`
    ].join("\n");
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

    let balasan;
    switch (parsed.perintah) {
        case "menu":
        case "help":
        case "bantuan":
            balasan = menuTeks();
            break;
        case "terbaru":
        case "order":
        case "orders":
        case "riwayat":
            balasan = await jawabTerbaru(parsed.arg);
            break;
        case "pending":
        case "tunggu":
            balasan = await jawabPending();
            break;
        case "hari":
        case "hariini":
        case "today":
        case "ringkasan":
        case "statistik":
        case "omzet":
            balasan = await jawabRingkasanHari();
            break;
        case "cari":
        case "cek":
            balasan = await jawabCari(parsed.arg);
            break;
        default:
            balasan = `Perintah "/${parsed.perintah}" tidak dikenal.\n\n${menuTeks()}`;
    }

    try {
        const hasil = await sendUserSecurityWhatsApp(toFonntePhone(pengirim), balasan.slice(0, 3800));
        if (hasil?.success === false) {
            console.error("Balasan perintah WA ditolak gateway:", hasil.reason || hasil.error || "unknown");
        }
        return { handled: true, command: parsed.perintah, replySent: hasil?.success !== false };
    } catch (error) {
        console.error("Balasan perintah WA gagal:", error.message);
        return { handled: true, command: parsed.perintah, replySent: false };
    }
}

module.exports = { maybeHandleOwnerCommand };
