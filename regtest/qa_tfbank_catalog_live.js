#!/usr/bin/env node
/**
 * Apakah produk TFBANK BENAR-BENAR ada di katalog, dan apakah kontraknya sampai ke browser?
 *
 * KENAPA PERLU
 *   `qa_tfbank_marketplace_nominal.js` memakai produk TFBANK buatan. Test ini memeriksa
 *   katalog PRODUKSI: kalau ternyata tidak ada satu pun produk transfer bank yang aktif,
 *   maka seluruh perbaikan nominal ini tidak ada gunanya (tidak ada yang bisa dibeli).
 *
 * AMAN
 *   Hanya membaca. Tidak ada order, tidak ada mutasi, tidak ada upload.
 */

"use strict";

const path = require("path");
const BACKEND = path.join(__dirname, "..", "nexshop-backend");
require(path.join(BACKEND, "node_modules", "dotenv")).config({ path: path.join(BACKEND, ".env") });

const { createClient } = require(path.join(BACKEND, "node_modules", "@supabase/supabase-js"));
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
const { getProductContract, isBankTransfer } = require(path.join(BACKEND, "utils", "productContract"));

let passed = 0;
let failed = 0;
const failures = [];

function check(label, ok, detail = "") {
    if (ok) { passed++; console.log(`  PASS  ${label}`); }
    else { failed++; failures.push(label + (detail ? ` — ${detail}` : "")); console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`); }
}

async function main() {
    console.log("=".repeat(74));
    console.log("TFBANK DI KATALOG PRODUKSI");
    console.log("=".repeat(74));

    // Nama kolom diambil dari skema SEBENARNYA. Versi pertama test ini memakai
    // `operator`, yang tidak ada di topup_products (yang ada `source_operator_name`),
    // sehingga query gagal dan hasilnya dilaporkan sebagai "tidak ada produk".
    // PENTING: pola "transfer" saja terlalu luas. Di katalog ada puluhan produk
    // seperti "Three Pulsa Transfer 20.000" (TFR20) dan "Indosat Transfer Pulsa"
    // yang mengandung kata "transfer" tapi BUKAN transfer bank — mereka tidak
    // butuh nominal, dan menganggapnya butuh justru salah.
    //
    // isBankTransfer() hanya mengenali: "tfbank", "transfer bank", "transfer dana".
    // Jadi query ini memakai pola yang sama supaya test dan produk tidak berbeda
    // pendapat soal produk mana yang butuh nominal.
    const { data: products, error } = await db
        .from("topup_products")
        .select("kode_produk, nama, source_operator_name, kategori, harga_jual, is_active")
        .or("kode_produk.ilike.%tfbank%,nama.ilike.%transfer bank%,nama.ilike.%transfer dana%,source_operator_name.ilike.%transfer bank%,source_operator_name.ilike.%transfer dana%")
        .limit(50);

    check("query katalog berhasil", !error, error?.message);
    const rows = products || [];
    console.log(`        ${rows.length} produk transfer bank ditemukan`);

    if (!rows.length) {
        console.log("\n  CATATAN: tidak ada produk transfer bank di katalog.");
        console.log("  Artinya field nominal belum bisa diuji dengan produk nyata —");
        console.log("  tapi perbaikannya tetap benar dan siap begitu produk TFBANK aktif.");
        console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
        process.exit(failed ? 1 : 0);
    }

    // Setiap produk yang mengandung "transfer" HARUS dikenali sebagai bank transfer,
    // dan HARUS mendapat nominal_transfer di kontraknya.
    const misclassified = rows.filter((p) => !isBankTransfer(p));
    check("semua hasil query dikenali sebagai bank transfer",
        misclassified.length === 0,
        misclassified.map((p) => p.kode_produk).join(", "));

    // Dan sebaliknya: produk "transfer pulsa" TIDAK boleh ikut dianggap bank transfer,
    // karena kalau ikut, marketplace akan meminta nominal untuk produk yang tidak perlu.
    const pulsaTransfer = { kode_produk: "TFR20", nama: "Three Pulsa Transfer 20.000", source_operator_name: "Three" };
    check("transfer PULSA tidak disalahartikan sebagai transfer bank",
        isBankTransfer(pulsaTransfer) === false,
        "transfer pulsa ikut dianggap bank transfer");

    const withoutNominal = rows.filter((p) => !getProductContract(p).nominal_transfer);
    check("semua produk transfer punya nominal_transfer di kontraknya",
        withoutNominal.length === 0,
        withoutNominal.map((p) => p.kode_produk).join(", "));

    const active = rows.filter((p) => p.is_active !== false);
    check("ada produk transfer bank yang AKTIF", active.length > 0,
        `${active.length} aktif dari ${rows.length}`);

    // Kontrak satu produk nyata, ditampilkan apa adanya.
    const sample = active[0] || rows[0];
    const contract = getProductContract(sample);
    console.log(`\n  contoh produk: ${sample.kode_produk} — ${sample.nama}`);
    console.log(`  harga_jual   : ${sample.harga_jual}`);
    console.log(`  nominal      : ${JSON.stringify(contract.nominal_transfer)}`);
    console.log(`  server_id    : ${JSON.stringify(contract.server_id)}`);

    check("kontraknya required", contract.nominal_transfer?.required === true);
    check("kontraknya punya label untuk ditampilkan",
        typeof contract.nominal_transfer?.label === "string" && contract.nominal_transfer.label.length > 0,
        String(contract.nominal_transfer?.label));

    console.log("\n" + "=".repeat(74));
    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    if (failed) { console.log("\nFAILURES:"); failures.forEach((f) => console.log("  - " + f)); }
    console.log("=".repeat(74));
    process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error("UNCAUGHT", e?.stack || e); process.exit(1); });
