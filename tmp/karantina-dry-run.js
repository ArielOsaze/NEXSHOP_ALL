/**
 * DRY RUN — karantina katalog region (Opsi C).
 *
 * Menghitung PERSIS apa yang akan terjadi kalau karantina dijalankan,
 * TANPA mengubah satu baris pun. Jalankan dulu, periksa angkanya, baru
 * jalankan versi --apply.
 *
 * Jalankan: node tmp/karantina-dry-run.js
 */

const path = require("path");
const fs = require("fs");

const BACKEND = path.join(__dirname, "..", "nexshop-backend");
process.chdir(BACKEND);

const supabase = require(path.join(BACKEND, "config/db"));
const catalogService = require(path.join(BACKEND, "services/catalogService"));

// fetchCatalogFull tidak di-export oleh catalogService; ambil lewat modul
// sementara supaya dry-run memakai fungsi yang SAMA dengan produksi.
function loadInternalFetch() {
    const file = path.join(BACKEND, "services", "catalogService.js");
    const src = fs.readFileSync(file, "utf8");
    const wrapped = src.replace(
        "exports.prepareSupplierRegionCatalog",
        "module.exports.__fetchCatalogFull = fetchCatalogFull;\nexports.prepareSupplierRegionCatalog"
    );
    const mod = { exports: {} };
    // require() bawaan script ini menyelesaikan path relatif terhadap tmp/,
    // bukan terhadap services/ — jadi bikin require khusus untuk file itu.
    const localRequire = require("module").createRequire(file);
    const fn = new Function("module", "exports", "require", "__dirname", "__filename", wrapped);
    fn(mod, mod.exports, localRequire, path.join(BACKEND, "services"), file);
    return mod.exports.__fetchCatalogFull;
}

async function ambilSemuaProduk() {
    const semua = [];
    let from = 0;
    for (;;) {
        const { data, error } = await supabase
            .from("topup_products")
            .select("kode_produk, nama, kategori, is_active, auto_managed, harga_beli, harga_jual, source_status")
            .range(from, from + 999);
        if (error) throw error;
        if (!data || data.length === 0) break;
        semua.push(...data);
        if (data.length < 1000) break;
        from += 1000;
    }
    return semua;
}

(async () => {
    console.log("=".repeat(72));
    console.log("  DRY RUN — KARANTINA KATALOG REGION (tidak mengubah apa pun)");
    console.log("=".repeat(72));
    console.log();

    console.log("1. Mengambil katalog dari supplier...");
    const fetchCatalogFull = loadInternalFetch();
    let raw;
    try {
        raw = await fetchCatalogFull();
    } catch (err) {
        console.log("   GAGAL fetch supplier:", err.message);
        process.exit(1);
    }
    console.log("   produk dari supplier :", raw.length);

    const { eligible, rejected } = catalogService.prepareSupplierRegionCatalog(raw);
    console.log("   eligible (Indonesia) :", eligible.length);
    console.log("   rejected (tidak)     :", rejected.length);

    console.log();
    console.log("2. Membaca database...");
    const semua = await ambilSemuaProduk();
    const aktif = semua.filter((r) => r.is_active === true);
    const eligibleSet = new Set(eligible.map((r) => r.code || r.kode_produk || r.produk));

    const tetapAktif = aktif.filter((r) => eligibleSet.has(r.kode_produk));
    const akanKarantina = aktif.filter((r) => !eligibleSet.has(r.kode_produk));

    console.log("   total baris          :", semua.length);
    console.log("   aktif sekarang       :", aktif.length);

    console.log();
    console.log("=".repeat(72));
    console.log("  HASIL DRY RUN");
    console.log("=".repeat(72));
    console.log("  TETAP AKTIF          :", tetapAktif.length);
    console.log("  DIKARANTINA          :", akanKarantina.length);
    console.log();

    console.log("  Contoh yang TETAP AKTIF:");
    tetapAktif.slice(0, 8).forEach((r) => console.log("    ", r.kode_produk.padEnd(22), String(r.nama || "").slice(0, 40)));

    console.log();
    console.log("  Contoh yang DIKARANTINA:");
    akanKarantina.slice(0, 8).forEach((r) => console.log("    ", r.kode_produk.padEnd(22), String(r.nama || "").slice(0, 40)));

    // Simpan daftar lengkap untuk keperluan rollback
    const outPath = path.join(__dirname, "karantina-daftar.json");
    fs.writeFileSync(outPath, JSON.stringify({
        dibuat: new Date().toISOString(),
        total_aktif_sebelum: aktif.length,
        tetap_aktif: tetapAktif.map((r) => r.kode_produk),
        dikarantina: akanKarantina.map((r) => r.kode_produk)
    }, null, 2));
    console.log();
    console.log("  Daftar lengkap disimpan di:", outPath);
    console.log("  (dipakai untuk rollback kalau hasilnya tidak sesuai)");
})();
