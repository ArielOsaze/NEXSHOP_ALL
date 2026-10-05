/* Buktikan getProducts() menyaring produk nonaktif dan membersihkan kolom.
 *
 * KENAPA PERLU DIUJI LANGSUNG
 *   Uji produksi baru bisa membuktikan setelah deploy. Sebelum itu, handler
 *   dijalankan di sini dengan data tiruan yang berisi produk aktif DAN
 *   nonaktif, supaya perbaikannya terbukti bekerja lebih dulu.
 *
 * YANG DIBUKTIKAN
 *   1. Produk berstatus source_status "inactive" TIDAK ikut dikirim.
 *   2. Produk berstatus "active" tetap ikut.
 *   3. Produk tanpa source_status (ditambahkan manual) tetap ikut.
 *   4. Kolom internal (source_raw_hash, source_product_id, dll) tidak ada.
 *   5. harga_beli tidak ada.
 *   6. Kolom yang DIBUTUHKAN frontend tetap ada (kode_produk, harga_jual,
 *      checkout_contract, butuh_server_id, target_kind, order_category).
 */
const path = require("path");
const Module = require("module");

const BACKEND = path.join(__dirname, "..", "..", "nexshop-backend");

function produk(o) {
    return {
        id: o.id, kode_produk: o.kode, nama: o.nama, deskripsi: null,
        kategori: "Gaming", harga_beli: 20000, harga_jual: 25000,
        butuh_server_id: false, is_active: true, sort_order: 0,
        operator_logo: null, item_icon: null,
        source: "tokovoucher", source_product_id: "10754",
        source_category_id: "1", source_category_name: "Topup Game",
        source_operator_id: "4", source_operator_name: "PUBG Mobile",
        source_jenis_id: "922", source_jenis_name: "PUBG Mobile ID (KP)",
        source_status: o.status,
        source_last_seen_at: "2026-09-26T15:26:04.881+00:00",
        source_last_synced_at: "2026-09-26T15:26:04.881+00:00",
        source_raw_hash: "dfda71ebb320c9b3e19ba046368552d5",
        source_missing_count: 0, source_requires_server_id: false,
        auto_managed: false, manual_category_override: false,
        manual_name_override: false, manual_image_override: false,
        source_format_form: "[]", target_kind: "player_id",
        checkout_contract: { version: "tokovoucher-v1", target: { kind: "player_id" } }
    };
}

const DATA = [
    produk({ id: 1, kode: "ML86", nama: "Mobile Legends 86", status: "active" }),
    produk({ id: 2, kode: "PUBGMKP11950", nama: "11950 UC (NONAKTIF)", status: "inactive" }),
    produk({ id: 3, kode: "RXNG15840", nama: "Ragnarok 15840 (NONAKTIF)", status: "inactive" }),
    produk({ id: 4, kode: "MANUAL01", nama: "Produk Manual", status: null }),
    produk({ id: 5, kode: "FF100", nama: "Free Fire 100", status: "active" })
];

/* Supabase tiruan. */
function buatSupabase() {
    function query(tabel) {
        const q = {
            _mulai: 0, _akhir: 999,
            select() { return q; }, eq() { return q; }, neq() { return q; },
            in() { return q; }, order() { return q; }, limit() { return q; },
            gte() { return q; }, lte() { return q; }, ilike() { return q; },
            or() { return q; }, not() { return q; }, is() { return q; },
            range(a, b) { q._mulai = a; q._akhir = b; return q; },
            single: async () => ({ data: DATA[0], error: null }),
            maybeSingle: async () => ({ data: DATA[0], error: null }),
            then(resolve) {
                let data = [];
                if (tabel === "topup_products") data = DATA.slice(q._mulai, q._akhir + 1);
                return Promise.resolve(resolve({ data, error: null }));
            }
        };
        return q;
    }
    return { from: query, rpc: async () => ({ data: null, error: null }), auth: { getUser: async () => ({ data: { user: null }, error: null }) } };
}

const asli = Module.prototype.require;
Module.prototype.require = function (nama) {
    if (/config\/db$/.test(nama) || nama === "./db" || nama === "../config/db") return buatSupabase();
    return asli.apply(this, arguments);
};

const controller = require(path.join(BACKEND, "controllers", "topupController"));

(async () => {
    const res = {
        _status: 200, _json: null,
        status(c) { res._status = c; return res; },
        json(b) { res._json = b; return res; },
        setHeader() { return res; }, end() { return res; }
    };
    await controller.getProducts({ user: null, query: {}, params: {}, body: {} }, res);

    const keluar = res._json;
    console.log("HTTP", res._status, "| jumlah produk dikirim:", Array.isArray(keluar) ? keluar.length : "(bukan array)");
    if (!Array.isArray(keluar)) { console.log(JSON.stringify(keluar).slice(0, 200)); return; }

    const kode = keluar.map((p) => p.kode_produk);
    console.log("\n════ PRODUK YANG DIKIRIM ════");
    for (const p of keluar) console.log(`  ${String(p.kode_produk).padEnd(16)} ${String(p.nama).slice(0, 30)}`);

    let gagal = 0;
    const cek = (nama, benar) => {
        console.log(`  ${benar ? "BENAR" : "SALAH"}  ${nama}`);
        if (!benar) gagal++;
    };

    console.log("\n════ HASIL ════");
    cek("produk aktif (ML86) ikut dikirim", kode.includes("ML86"));
    cek("produk aktif (FF100) ikut dikirim", kode.includes("FF100"));
    cek("produk manual (MANUAL01) ikut dikirim", kode.includes("MANUAL01"));
    cek("produk NONAKTIF (PUBGMKP11950) TIDAK dikirim", !kode.includes("PUBGMKP11950"));
    cek("produk NONAKTIF (RXNG15840) TIDAK dikirim", !kode.includes("RXNG15840"));

    const semuaKunci = new Set();
    keluar.forEach((p) => Object.keys(p).forEach((k) => semuaKunci.add(k)));
    const internal = ["source_raw_hash", "source_product_id", "source_missing_count", "source_last_seen_at",
        "source_last_synced_at", "source_category_id", "source_operator_id", "source_jenis_id",
        "source_format_form", "manual_category_override", "manual_name_override", "manual_image_override",
        "auto_managed", "source_requires_server_id", "source_category_name", "source_operator_name", "source_jenis_name"];
    console.log("\n════ KOLOM INTERNAL ════");
    for (const k of internal) {
        cek(`${k} tidak ikut terkirim`, !semuaKunci.has(k));
    }
    console.log("  (kolom yang benar-benar terkirim: " + [...semuaKunci].sort().join(", ") + ")");

    console.log("\n════ KOLOM YANG DIBUTUHKAN FRONTEND ════");
    for (const k of ["kode_produk", "nama", "harga_jual", "butuh_server_id", "target_kind", "order_category", "checkout_contract"]) {
        cek(`${k} tetap ada`, semuaKunci.has(k));
    }
    cek("harga_beli tidak ada", !semuaKunci.has("harga_beli"));

    console.log("\n" + (gagal === 0 ? "SEMUA BENAR" : `${gagal} PEMERIKSAAN GAGAL`));
    process.exit(gagal === 0 ? 0 : 1);
})().catch((e) => { console.error(e.stack || e); process.exit(2); });
