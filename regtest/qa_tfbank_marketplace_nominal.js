/**
 * Transfer bank (TFBANK) di marketplace harus punya input nominal.
 *
 * BUG YANG DIJAGA
 *   Marketplace tidak pernah punya field nominal, padahal backend menolak checkout
 *   transfer bank tanpa `nominal` ("Nominal transfer wajib diisi minimal Rp10.000").
 *   Jadi produk TFBANK di marketplace mustahil dibeli — tombol Bayar selalu gagal.
 *
 *   Ada DUA sebab, dan keduanya harus tetap tertutup:
 *     1. marketplace.html tidak punya input nominal dan tidak mengirim field-nya;
 *     2. kontrak produk yang dikirim ke browser TIDAK memuat `nominal_transfer`,
 *        padahal productContract.js sudah membuatnya — jadi frontend bahkan tidak
 *        punya cara tahu field itu dibutuhkan.
 *
 * TIDAK BUTUH DATABASE ATAU BROWSER
 *   Semuanya diperiksa dari sumber: kontrak produk dijalankan langsung (modul Node
 *   murni), dan sisi frontend diperiksa dari isi marketplace.html.
 */

"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const { getProductContract, isBankTransfer } = require(path.join(ROOT, "nexshop-backend", "utils", "productContract"));

let passed = 0;
let failed = 0;
const failures = [];

function check(label, ok, detail = "") {
    if (ok) { passed++; console.log(`  PASS  ${label}`); }
    else { failed++; failures.push(label + (detail ? ` — ${detail}` : "")); console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`); }
}

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

// Produk seperti yang dikirim supplier (nama & kode mengandung TFBANK).
const tfbankProduct = {
    kode_produk: "TFBANK",
    nama: "Transfer Antar Bank",
    operator: "Transfer Bank",
    kategori: "Transfer",
    harga_jual: 1000,
    harga_beli: 500
};

const normalProduct = {
    kode_produk: "MLBB86",
    nama: "86 Diamonds",
    operator: "Mobile Legends",
    kategori: "Voucher Game",
    butuh_server_id: true,
    harga_jual: 20000,
    harga_beli: 18000
};

async function main() {
    console.log("=".repeat(74));
    console.log("TFBANK NOMINAL DI MARKETPLACE");
    console.log("=".repeat(74));

    // ── 1. kontrak produk memang menandai bank transfer ─────────────────────────────
    console.log("\n1. kontrak produk");
    check("TFBANK dikenali sebagai bank transfer", isBankTransfer(tfbankProduct) === true);
    check("produk biasa TIDAK dikenali sebagai bank transfer", isBankTransfer(normalProduct) === false);

    const tfContract = getProductContract(tfbankProduct);
    check("kontrak TFBANK punya nominal_transfer", Boolean(tfContract.nominal_transfer),
        JSON.stringify(tfContract.nominal_transfer));
    check("nominal_transfer.required = true", tfContract.nominal_transfer?.required === true);
    check("nominal_transfer.visible = true", tfContract.nominal_transfer?.visible === true);
    check("punya label", typeof tfContract.nominal_transfer?.label === "string" && tfContract.nominal_transfer.label.length > 0,
        String(tfContract.nominal_transfer?.label));
    check("punya placeholder", typeof tfContract.nominal_transfer?.placeholder === "string",
        String(tfContract.nominal_transfer?.placeholder));

    const normalContract = getProductContract(normalProduct);
    check("produk biasa TIDAK dapat nominal_transfer", !normalContract.nominal_transfer,
        JSON.stringify(normalContract.nominal_transfer));

    // ── 2. SETIAP endpoint katalog meneruskan nominal_transfer ke browser ────────────
    console.log("\n2. kontrak yang dikirim ke browser (3 tempat serialisasi)");
    const serializers = [
        { file: "nexshop-backend/controllers/topupController.js", label: "topupController: katalog" },
        { file: "nexshop-backend/controllers/topupController.js", label: "topupController: grup produk" },
        { file: "nexshop-backend/services/catalogIndexService.js", label: "catalogIndexService" },
    ];
    for (const { file, label } of serializers) {
        const source = read(file);
        // BUG DI TEST INI sebelumnya: memakai split("checkout_contract: {"), padahal
        // sumbernya menulis `p.checkout_contract = {` — jadi 0 blok ditemukan dan
        // assertion gagal padahal kodenya benar. Regex ini menerima bentuk apa pun.
        const blocks = source.split(/checkout_contract\s*[:=]\s*\{/).slice(1);
        const withNominal = blocks.filter((b) => b.slice(0, 600).includes("nominal_transfer"));
        check(`${label}: semua blok checkout_contract menyertakan nominal_transfer`,
            blocks.length > 0 && withNominal.length === blocks.length,
            `${withNominal.length}/${blocks.length} blok`);
    }

    // ── 3. marketplace punya input nominal ──────────────────────────────────────────
    console.log("\n3. form checkout marketplace");
    const mkt = read("nexshop-frontend/marketplace.html");
    check("ada input nominal", /id="mktCheckoutNominal"/.test(mkt));
    check("input-nya type=number", /id="mktCheckoutNominal"[\s\S]{0,200}type="number"|type="number"[\s\S]{0,80}id="mktCheckoutNominal"/.test(mkt));
    check("ada wrapper untuk show/hide", /id="mktCheckoutNominalGroup"/.test(mkt));
    check("min=10000 (sama dengan backend)", /id="mktCheckoutNominal"[\s\S]{0,300}min="10000"/.test(mkt));
    check("max=50000000 (sama dengan backend)", /id="mktCheckoutNominal"[\s\S]{0,300}max="50000000"/.test(mkt));

    // ── 4. field-nya benar-benar dimunculkan & divalidasi ───────────────────────────
    console.log("\n4. logika menampilkan & memvalidasi");
    check("grup nominal di-toggle berdasarkan bank transfer",
        /mktCheckoutNominalGroup[\s\S]{0,200}classList\.toggle\("hidden"/.test(mkt));
    check("membaca nominal_transfer dari kontrak produk",
        /productContract\.nominal_transfer/.test(mkt));
    check("memvalidasi minimum 10000 sebelum kirim",
        /parsedNominal < 10000/.test(mkt));
    check("memvalidasi maksimum 50000000 sebelum kirim",
        /parsedNominal > 50000000/.test(mkt));
    check("menolak nominal bukan bilangan bulat aman",
        /Number\.isSafeInteger\(parsedNominal\)/.test(mkt));

    // ── 5. nominal BENAR-BENAR ikut terkirim ────────────────────────────────────────
    console.log("\n5. payload ke backend");
    check("payload menyertakan field nominal", /nominal:\s*nominalValue/.test(mkt),
        "field nominal tidak ada di payload");

    // ── 6. batas frontend == batas backend (kalau berbeda, user dapat error server) ──
    console.log("\n6. batas harus sama dengan backend");
    const backend = read("nexshop-backend/controllers/topupController.js");
    const backendMin = /transferNominal < (\d+)/.exec(backend);
    const backendMax = /transferNominal > (\d+)/.exec(backend);
    check("backend masih memakai batas yang sama",
        backendMin?.[1] === "10000" && backendMax?.[1] === "50000000",
        `min=${backendMin?.[1]} max=${backendMax?.[1]}`);
    check("frontend dan backend sama-sama 10000",
        mkt.includes('min="10000"') && backendMin?.[1] === "10000");
    check("frontend dan backend sama-sama 50000000",
        mkt.includes('max="50000000"') && backendMax?.[1] === "50000000");
    check("backend membaca req.body.nominal (nama field yang dikirim frontend)",
        /req\.body\.nominal/.test(backend));

    console.log("\n" + "=".repeat(74));
    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    if (failed) { console.log("\nFAILURES:"); failures.forEach((f) => console.log("  - " + f)); }
    console.log("=".repeat(74));
    process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error("UNCAUGHT", e?.stack || e); process.exit(1); });
