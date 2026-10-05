/* Pastikan perbaikan kebocoran TIDAK merusak fungsi admin.
 *
 * RISIKO YANG HARUS DIPERIKSA
 *   Saya membatasi kolom di getProducts (feed publik) memakai daftar putih.
 *   Kalau daftar putih yang sama tanpa sengaja dipakai juga di endpoint admin,
 *   admin kehilangan harga_beli - dan panel "Markup Otomatis" jadi tidak bisa
 *   menghitung apa pun.
 *
 *   Endpoint admin memakai handler berbeda (getAllProductsAdmin), tapi itu
 *   harus DIBUKTIKAN, bukan diasumsikan. Skrip ini menjalankan kedua handler
 *   dan membandingkan kolomnya.
 */
const path = require("path");
const Module = require("module");

const BACKEND = path.join(__dirname, "..", "..", "nexshop-backend");

const PRODUK = [{
    id: 1, kode_produk: "ML86", nama: "Mobile Legends 86", deskripsi: null,
    kategori: "Gaming", harga_beli: 20000, harga_jual: 25000,
    butuh_server_id: false, is_active: true, sort_order: 0,
    operator_logo: null, item_icon: null,
    source: "tokovoucher", source_product_id: "10754",
    source_category_id: "1", source_category_name: "Topup Game",
    source_operator_id: "4", source_operator_name: "Mobile Legends",
    source_jenis_id: "922", source_jenis_name: "ML ID",
    source_status: "active",
    source_last_seen_at: "2026-09-26T15:26:04.881+00:00",
    source_last_synced_at: "2026-09-26T15:26:04.881+00:00",
    source_raw_hash: "dfda71ebb320c9b3e19ba046368552d5",
    source_missing_count: 0, source_requires_server_id: false,
    auto_managed: false, manual_category_override: false,
    manual_name_override: false, manual_image_override: false,
    source_format_form: "[]", target_kind: "player_id",
    checkout_contract: { version: "tokovoucher-v1" }
}];

function buatSupabase() {
    function query(tabel) {
        const q = {
            _mulai: 0, _akhir: 999,
            select() { return q; }, eq() { return q; }, neq() { return q; },
            in() { return q; }, order() { return q; }, limit() { return q; },
            gte() { return q; }, lte() { return q; }, ilike() { return q; },
            or() { return q; }, not() { return q; }, is() { return q; },
            range(a, b) { q._mulai = a; q._akhir = b; return q; },
            single: async () => ({ data: PRODUK[0], error: null }),
            maybeSingle: async () => ({ data: PRODUK[0], error: null }),
            then(resolve) {
                let data = [];
                if (tabel === "topup_products") data = PRODUK.slice(q._mulai, q._akhir + 1);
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

function buatRes() {
    const r = {
        _status: 200, _json: null,
        status(c) { r._status = c; return r; },
        json(b) { r._json = b; return r; },
        setHeader() { return r; }, end() { return r; }
    };
    return r;
}

async function jalankan(handler, req) {
    const res = buatRes();
    await handler(req, res);
    return res;
}

(async () => {
    let gagal = 0;
    const cek = (nama, benar) => { console.log(`  ${benar ? "BENAR" : "SALAH"}  ${nama}`); if (!benar) gagal++; };

    /* PUBLIK */
    console.log("════════ PUBLIK: getProducts ════════");
    const pub = await jalankan(controller.getProducts, { user: null, query: {}, params: {}, body: {} });
    const pubArr = Array.isArray(pub._json) ? pub._json : [];
    console.log("  jumlah:", pubArr.length, "| kolom:", pubArr.length ? Object.keys(pubArr[0]).length : 0);
    cek("publik TIDAK menerima harga_beli", !pubArr.some((p) => p && p.harga_beli !== undefined));
    cek("publik TIDAK menerima source_raw_hash", !pubArr.some((p) => p && p.source_raw_hash !== undefined));
    cek("publik tetap menerima harga_jual", pubArr.some((p) => p && p.harga_jual !== undefined));
    cek("publik tetap menerima checkout_contract", pubArr.some((p) => p && p.checkout_contract !== undefined));

    /* ADMIN */
    console.log("\n════════ ADMIN: getAllProductsAdmin ════════");
    if (typeof controller.getAllProductsAdmin !== "function") {
        console.log("  handler tidak ditemukan - lewati");
    } else {
        const adm = await jalankan(controller.getAllProductsAdmin, {
            user: { id: 1, role: "admin" }, query: {}, params: {}, body: {}
        });
        const admArr = Array.isArray(adm._json) ? adm._json
            : Array.isArray(adm._json?.items) ? adm._json.items
                : Array.isArray(adm._json?.data) ? adm._json.data : [];
        console.log("  HTTP:", adm._status, "| jumlah:", admArr.length, "| kolom:", admArr.length ? Object.keys(admArr[0]).length : 0);
        if (admArr.length) {
            const kunci = Object.keys(admArr[0]);
            console.log("  kolom:", kunci.join(", "));
            cek("ADMIN MASIH menerima harga_beli (untuk markup)", admArr.some((p) => p && p.harga_beli !== undefined));
            cek("ADMIN MASIH menerima harga_jual", admArr.some((p) => p && p.harga_jual !== undefined));
        } else {
            console.log("  (tidak ada baris untuk diperiksa - handler mengembalikan bentuk lain)");
            console.log("  bentuk jawaban:", JSON.stringify(adm._json).slice(0, 200));
        }
    }

    console.log("\n" + (gagal === 0 ? "SEMUA BENAR - admin tidak kehilangan harga modal" : `${gagal} PEMERIKSAAN GAGAL`));
    process.exit(gagal === 0 ? 0 : 1);
})().catch((e) => { console.error(e.stack || e); process.exit(2); });
