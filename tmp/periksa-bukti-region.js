/**
 * Memeriksa MENGAPA produk Indonesia dikarantina: membandingkan contoh
 * produk yang jelas-jelas Indonesia dengan bukti yang dipunya supplier.
 *
 * Jalankan: node tmp/periksa-bukti-region.js
 */

const path = require("path");
const fs = require("fs");

const BACKEND = path.join(__dirname, "..", "nexshop-backend");
process.chdir(BACKEND);

const catalogService = require(path.join(BACKEND, "services/catalogService"));
const { classifyIndonesiaRegion } = require(path.join(BACKEND, "utils", "topupHelpers"));

function loadInternalFetch() {
    const file = path.join(BACKEND, "services", "catalogService.js");
    const src = fs.readFileSync(file, "utf8");
    const wrapped = src.replace(
        "exports.prepareSupplierRegionCatalog",
        "module.exports.__fetchCatalogFull = fetchCatalogFull;\nexports.prepareSupplierRegionCatalog"
    );
    const mod = { exports: {} };
    const localRequire = require("module").createRequire(file);
    const fn = new Function("module", "exports", "require", "__dirname", "__filename", wrapped);
    fn(mod, mod.exports, localRequire, path.join(BACKEND, "services"), file);
    return mod.exports.__fetchCatalogFull;
}

(async () => {
    const fetchCatalogFull = loadInternalFetch();
    const raw = await fetchCatalogFull();

    // Produk yang JELAS Indonesia menurut namanya, untuk melihat kenapa ditolak.
    const penanda = /telkomsel|indosat|isat|tri\b|smartfren|dana|sakuku|ovo|gopay|shopeepay|pdam|pln|token listrik|xl\b|byu|axis|linkaja/i;

    const jelasIndonesia = raw.filter((r) => penanda.test(String(r.nama || r.name || "")));
    console.log("Produk yang namanya JELAS Indonesia:", jelasIndonesia.length);
    console.log();

    // Bagi berdasarkan keputusan filter
    let lolos = 0, ditolak = 0;
    const contohDitolak = [];
    const contohLolos = [];

    for (const r of jelasIndonesia) {
        const sku = r.code || r.kode_produk || r.produk;
        const desc = r.description ?? r.deskripsi;
        const hasil = classifyIndonesiaRegion({ kode_produk: sku, supplier_sku: sku, supplier_description: desc });
        if (hasil === "indonesia") { lolos++; if (contohLolos.length < 4) contohLolos.push({ sku, desc }); }
        else { ditolak++; if (contohDitolak.length < 6) contohDitolak.push({ sku, nama: r.nama || r.name, desc, hasil }); }
    }

    console.log("  lolos filter  :", lolos);
    console.log("  DITOLAK filter:", ditolak, "  <-- produk Indonesia yang akan dikarantina");
    console.log();

    console.log("=== CONTOH YANG DITOLAK (padahal jelas Indonesia) ===");
    contohDitolak.forEach((c) => {
        console.log();
        console.log("  SKU  :", c.sku);
        console.log("  Nama :", String(c.nama || "").slice(0, 60));
        console.log("  Desc :", c.desc === null || c.desc === undefined ? "(NULL / tidak ada)" : JSON.stringify(String(c.desc).slice(0, 110)));
        console.log("  Hasil:", c.hasil);
    });

    console.log();
    console.log("=== CONTOH YANG LOLOS ===");
    contohLolos.forEach((c) => {
        console.log();
        console.log("  SKU  :", c.sku);
        console.log("  Desc :", JSON.stringify(String(c.desc || "").slice(0, 110)));
    });

    // Statistik deskripsi supplier secara keseluruhan
    console.log();
    console.log("=== STATISTIK DESKRIPSI SUPPLIER ===");
    let adaDesc = 0, kosongDesc = 0, descSebutIndonesia = 0;
    for (const r of raw) {
        const d = r.description ?? r.deskripsi;
        if (typeof d === "string" && d.trim()) {
            adaDesc++;
            if (/indonesia/i.test(d)) descSebutIndonesia++;
        } else kosongDesc++;
    }
    console.log("  punya deskripsi          :", adaDesc);
    console.log("  deskripsi kosong/NULL    :", kosongDesc);
    console.log("  deskripsi menyebut Indonesia:", descSebutIndonesia);
    console.log();
    console.log("  ^ Hanya produk dengan deskripsi yang menyebut Indonesia yang");
    console.log("    dianggap layak. Sisanya dikarantina walau jelas produk Indonesia.");
})();
