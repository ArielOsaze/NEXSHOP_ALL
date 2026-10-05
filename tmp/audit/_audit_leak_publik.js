/* UJI KEBOCORAN PUBLIK — jalankan handler katalog ASLI, periksa isi jawabannya.
 *
 * KENAPA TIDAK CUKUP MEMBACA KODE
 *   `delete p.harga_beli` ada di satu tempat, tapi ada BANYAK handler katalog
 *   (publik, marketplace, grup, admin). Satu handler yang lupa menghapusnya =
 *   harga modal bocor ke siapa pun. Jadi setiap handler yang bisa dipanggil
 *   tanpa login dijalankan sungguhan, lalu jawabannya diperiksa isinya.
 *
 * YANG DICARI DI JAWABAN
 *   - harga_beli / harga_modal / cost  (harga modal = margin internal)
 *   - source_status, source_* internal
 *   - manual_category_override, manual_name_override
 *   - field apa pun yang mengandung "beli", "modal", "cost", "margin", "supplier"
 */
const path = require("path");
const Module = require("module");

const BACKEND = path.join(__dirname, "..", "..", "nexshop-backend");

/* Baris produk lengkap seperti di DB, TERMASUK kolom internal. */
const PRODUK = [{
    id: 1, nama: "Mobile Legends 86 Diamond", kode_produk: "ML86",
    kategori: "Pulsa", source_category_id: "9", source_category_name: "Pulsa",
    source_operator_id: "op1", source_operator_name: "Telkomsel",
    source_jenis_name: "Reguler", source_format_form: "1", source_requires_server_id: false,
    harga_beli: 20000, harga_jual: 25000, butuh_server_id: false,
    source_status: "active", operator_logo: null, item_icon: null,
    manual_category_override: null, manual_name_override: null,
    is_active: true
}];

/* Supabase tiruan yang menjawab semua bentuk query yang dipakai controller. */
function buatSupabase() {
    function query(tabel) {
        const q = {
            _tabel: tabel,
            select() { return q; },
            eq() { return q; },
            neq() { return q; },
            in() { return q; },
            order() { return q; },
            limit() { return q; },
            range() { return q; },
            gte() { return q; },
            lte() { return q; },
            ilike() { return q; },
            or() { return q; },
            not() { return q; },
            is() { return q; },
            single: async () => ({ data: PRODUK[0], error: null }),
            maybeSingle: async () => ({ data: PRODUK[0], error: null }),
            then(resolve) {
                let data = [];
                if (tabel === "topup_products") data = PRODUK;
                else if (tabel === "topup_category_map") data = [];
                else data = [];
                return Promise.resolve(resolve({ data, error: null }));
            }
        };
        return q;
    }
    return {
        from: query,
        rpc: async () => ({ data: null, error: null }),
        auth: { getUser: async () => ({ data: { user: null }, error: null }) }
    };
}

const dbTiruan = buatSupabase();
const asli = Module.prototype.require;
Module.prototype.require = function (nama) {
    if (/config\/db$/.test(nama) || nama === "./db" || nama === "../config/db") return dbTiruan;
    return asli.apply(this, arguments);
};

const controller = require(path.join(BACKEND, "controllers", "topupController"));

/* Field yang TIDAK BOLEH muncul di jawaban publik. */
const TERLARANG = [
    "harga_beli", "harga_modal", "modal", "cost", "margin", "supplier_cost",
    "source_status", "manual_category_override", "manual_name_override",
    "source_category_id", "source_operator_id"
];

function cariTerlarang(obj, jalur = "", hasil = []) {
    if (obj === null || obj === undefined) return hasil;
    if (Array.isArray(obj)) {
        obj.forEach((v, i) => cariTerlarang(v, `${jalur}[${i}]`, hasil));
        return hasil;
    }
    if (typeof obj === "object") {
        for (const [k, v] of Object.entries(obj)) {
            const kl = k.toLowerCase();
            if (TERLARANG.some((t) => kl.includes(t))) hasil.push(`${jalur}.${k} = ${JSON.stringify(v)}`);
            cariTerlarang(v, `${jalur}.${k}`, hasil);
        }
    }
    return hasil;
}

/* Tiruan req/res Express yang merekam jawaban. */
function buatRes() {
    const r = {
        _status: 200, _json: null, _sent: null,
        status(c) { r._status = c; return r; },
        json(b) { r._json = b; return r; },
        send(b) { r._sent = b; return r; },
        setHeader() { return r; },
        end() { return r; }
    };
    return r;
}

async function uji(label, handler, req) {
    const res = buatRes();
    try {
        await handler(req, res);
    } catch (e) {
        console.log(`  ${label.padEnd(38)} ERROR: ${String(e.message).slice(0, 70)}`);
        return;
    }
    const body = res._json !== null ? res._json : res._sent;
    const temuan = cariTerlarang(body);
    const status = res._status;
    const ukuran = JSON.stringify(body ?? null).length;
    const tanda = temuan.length ? ">>> BOCOR <<<" : "aman";
    console.log(`  ${label.padEnd(38)} HTTP ${String(status).padEnd(4)} ${String(ukuran).padStart(6)}B  ${tanda}`);
    for (const t of temuan.slice(0, 8)) console.log(`      ${t}`);
    return temuan.length;
}

(async () => {
    console.log("════════════════════════════════════════════════════════════════");
    console.log("KEBOCORAN PUBLIK — handler katalog dipanggil tanpa login");
    console.log("════════════════════════════════════════════════════════════════");

    let total = 0;
    const req = { user: null, query: {}, params: {}, body: {} };

    if (typeof controller.getPublicCatalog === "function") {
        total += await uji("getPublicCatalog (publik)", controller.getPublicCatalog, { ...req });
    }
    if (typeof controller.getCatalogGames === "function") {
        total += await uji("getCatalogGames (publik)", controller.getCatalogGames, { ...req });
    }
    if (typeof controller.getCatalogOperators === "function") {
        total += await uji("getCatalogOperators (publik)", controller.getCatalogOperators, { ...req });
    }
    if (typeof controller.getCatalogGroupProducts === "function") {
        total += await uji("getCatalogGroupProducts (publik)", controller.getCatalogGroupProducts, { ...req, params: { jenis: "1", id: "op1" } });
    }
    if (typeof controller.getPublicFullCatalog === "function") {
        total += await uji("getPublicFullCatalog (publik)", controller.getPublicFullCatalog, { ...req });
    }
    if (typeof controller.getPublicStatus === "function") {
        total += await uji("getPublicStatus (publik)", controller.getPublicStatus, { ...req, params: { id: "TP1" } });
    }

    console.log("\n════════════════════════════════════════════════════════════════");
    console.log(total === 0
        ? "KESIMPULAN: tidak ada field internal yang bocor di jawaban publik."
        : `KESIMPULAN: ${total} field internal BOCOR ke jawaban publik.`);
    console.log("════════════════════════════════════════════════════════════════");
    process.exit(total === 0 ? 0 : 1);
})().catch((e) => { console.error(e.stack || e); process.exit(2); });
