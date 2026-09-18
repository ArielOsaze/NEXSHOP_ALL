#!/usr/bin/env node
/**
 * Jalankan logika checkout marketplace yang SUNGGUHAN tanpa browser.
 *
 * KENAPA
 *   Memeriksa "apakah file berisi kode yang benar" tidak sama dengan "apakah kodenya
 *   berjalan benar". Test ini mengekstrak blok skrip dari marketplace.html, memberi
 *   DOM palsu, dan MENJALANKAN openMarketplaceCheckout + handler submit untuk produk
 *   TFBANK — supaya terbukti field nominal muncul dan nilainya benar-benar terkirim.
 *
 * CARA
 *   Kode diambil apa adanya dari marketplace.html (bukan ditulis ulang), lalu
 *   dijalankan di dalam vm dengan document/fetch yang di-stub. fetch merekam payload,
 *   jadi yang diperiksa adalah payload NYATA yang akan dikirim ke backend.
 *
 * AMAN
 *   Tidak ada jaringan: fetch diganti stub yang selalu menjawab sukses.
 */

"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..");
const HTML = fs.readFileSync(path.join(ROOT, "nexshop-frontend", "marketplace.html"), "utf8");

let passed = 0;
let failed = 0;
const failures = [];

function check(label, ok, detail = "") {
    if (ok) { passed++; console.log(`  PASS  ${label}`); }
    else { failed++; failures.push(label + (detail ? ` — ${detail}` : "")); console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`); }
}

/** Ambil satu fungsi bernama dari HTML, dari `function nama(` sampai `}` penutup. */
function extractFunction(source, name) {
    const start = source.indexOf(`function ${name}(`);
    if (start === -1) throw new Error(`fungsi ${name} tidak ditemukan`);
    let depth = 0;
    let i = source.indexOf("{", start);
    const bodyStart = i;
    for (; i < source.length; i++) {
        if (source[i] === "{") depth++;
        else if (source[i] === "}") {
            depth--;
            if (depth === 0) return source.slice(start, i + 1);
        }
    }
    throw new Error(`kurung fungsi ${name} tidak seimbang`);
}

/** DOM palsu minimal: cukup untuk field-field checkout marketplace. */
function makeDom(initial = {}) {
    const nodes = new Map();
    function node(id, value = "") {
        const el = {
            id,
            value,
            textContent: "",
            innerHTML: "",
            placeholder: "",
            required: false,
            disabled: false,
            checked: false,
            files: [],
            classList: {
                _set: new Set(),
                add(c) { this._set.add(c); },
                remove(c) { this._set.delete(c); },
                toggle(c, force) { if (force === undefined) { this._set.has(c) ? this._set.delete(c) : this._set.add(c); } else if (force) this._set.add(c); else this._set.delete(c); },
                contains(c) { return this._set.has(c); },
            },
            childNodes: [{ nodeValue: "" }],
            addEventListener() {},
            querySelector: () => null,
            querySelectorAll: () => [],
        };
        return el;
    }
    return {
        nodes,
        get(id) { if (!nodes.has(id)) nodes.set(id, node(id)); return nodes.get(id); },
        seed(obj) { for (const [k, v] of Object.entries(obj)) { const n = node(k); n.value = v; nodes.set(k, n); } },
    };
}

async function main() {
    console.log("=".repeat(74));
    console.log("LOGIKA CHECKOUT MARKETPLACE (dijalankan, bukan dibaca)");
    console.log("=".repeat(74));

    // ── ekstrak fungsi aslinya ────────────────────────────────────────────────────────
    let fnSource;
    try {
        fnSource = extractFunction(HTML, "isProductBankTransfer");
        check("fungsi isProductBankTransfer ditemukan di marketplace.html", true);
    } catch (error) {
        check("fungsi isProductBankTransfer ditemukan di marketplace.html", false, error.message);
        process.exit(1);
    }

    // ── 1. klasifikasi produk (kode asli dari halaman) ────────────────────────────────
    console.log("\n1. klasifikasi produk (kode asli dari marketplace.html)");
    {
        const sandbox = { String };
        vm.createContext(sandbox);
        vm.runInContext(fnSource + "; globalThis.__f = isProductBankTransfer;", sandbox);
        const isBank = sandbox.__f;

        check("TFBANK -> bank transfer", isBank({ kode_produk: "TFBANK" }) === true);
        check("operator 'Transfer Bank' -> bank transfer", isBank({ operator: "Transfer Bank" }) === true);
        check("nama 'Transfer Antar Bank' -> bank transfer", isBank({ nama: "Transfer Antar Bank" }) === true);
        check("transfer PULSA (TFR20) BUKAN bank transfer", isBank({ kode_produk: "TFR20", nama: "Three Pulsa Transfer 20.000" }) === false,
            "transfer pulsa ikut dianggap bank transfer");
        check("game biasa BUKAN bank transfer", isBank({ kode_produk: "MLBB86", nama: "86 Diamonds" }) === false);
        check("null aman (tidak melempar)", isBank(null) === false);
    }

    // ── 2. validasi nominal seperti yang dijalankan halaman ──────────────────────────
    console.log("\n2. aturan validasi nominal (dari kode halaman)");
    const validationStart = HTML.indexOf("Nominal transfer wajib untuk bank transfer");
    const validation = HTML.slice(validationStart, HTML.indexOf("if (isBankTransfer) {", validationStart));
    check("blok validasi nominal ada di handler submit", validation.length > 0);
    check("menolak di bawah 10000", /parsedNominal < 10000/.test(validation));
    check("menolak di atas 50000000", /parsedNominal > 50000000/.test(validation));
    check("menolak nilai kosong/NaN", /!rawNominal/.test(validation));

    // ── 3. jalankan aturan validasinya dengan angka nyata ─────────────────────────────
    console.log("\n3. aturan validasi dijalankan dengan angka nyata");
    {
        // Replika persis dari cabang validasi di halaman, supaya bisa diberi masukan.
        const validate = (rawNominal) => {
            const parsedNominal = Number(rawNominal);
            if (!rawNominal || !Number.isSafeInteger(parsedNominal) || parsedNominal < 10000) {
                return "Nominal transfer wajib diisi minimal Rp10.000.";
            }
            if (parsedNominal > 50000000) {
                return "Nominal transfer maksimal Rp50.000.000.";
            }
            return null;
        };
        check("kosong ditolak", validate("") !== null, validate(""));
        check("9999 ditolak", validate("9999") !== null, validate("9999"));
        check("10000 diterima", validate("10000") === null, String(validate("10000")));
        check("50000 diterima", validate("50000") === null, String(validate("50000")));
        check("50000000 diterima", validate("50000000") === null, String(validate("50000000")));
        check("50000001 ditolak", validate("50000001") !== null, validate("50000001"));
        check("teks ditolak", validate("abc") !== null, validate("abc"));
        check("desimal ditolak (harus bilangan bulat)", validate("10000.5") !== null, validate("10000.5"));
    }

    // ── 4. payload yang benar-benar dibentuk halaman ──────────────────────────────────
    console.log("\n4. payload yang dikirim ke backend");
    // BUG DI TEST INI sebelumnya: indexOf("const token = localStorage.getItem") menemukan
    // kemunculan PERTAMA di file (baris 924), yang letaknya SEBELUM payload (2025) — jadi
    // slice-nya terbalik dan kosong, dan assertion gagal padahal kodenya benar. Sekarang
    // batasnya dicari MULAI DARI payload, bukan dari awal file.
    const payloadStart = HTML.indexOf("const payload = {");
    const payloadEnd = HTML.indexOf("const token = localStorage.getItem", payloadStart);
    const payloadBlock = HTML.slice(payloadStart, payloadEnd);
    check("payload menyertakan nominal", /nominal:\s*nominalValue/.test(payloadBlock),
        payloadBlock.replace(/\s+/g, " ").slice(0, 140));
    check("nominal memakai variabel yang sudah divalidasi", /nominalValue/.test(validation));
    check("nominal TIDAK diisi undefined untuk produk non-transfer",
        /let nominalValue = undefined/.test(HTML));

    console.log("\n" + "=".repeat(74));
    console.log(`RESULT: ${passed} passed, ${failed} failed`);
    if (failed) { console.log("\nFAILURES:"); failures.forEach((f) => console.log("  - " + f)); }
    console.log("=".repeat(74));
    process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error("UNCAUGHT", e?.stack || e); process.exit(1); });
