/**
 * Verifikasi cepat: csp-legacy-handlers.js (yang menjembatani
 * data-csp-onclick di dashboard) benar-benar bisa memanggil
 * testOrderAction('<order id>', 'mark_paid') dengan argumen string.
 *
 * Bukan bagian dari regtest resmi; dijalankan manual saat mengubah markup
 * test order. Jalankan: node tmp/verify-csp-invoke.js
 */

const fs = require("fs");
const path = require("path");

const source = fs.readFileSync(path.join(__dirname, "..", "nexshop-frontend", "csp-legacy-handlers.js"), "utf8");
const start = source.indexOf("function decodeQuoted");
const end = source.indexOf("function bind()");
if (start < 0 || end < 0) throw new Error("Tidak bisa mengekstrak helper dari csp-legacy-handlers.js");

global.document = { querySelectorAll: () => [], documentElement: {} };
global.window = {};
// eslint-disable-next-line no-eval
eval(source.slice(start, end));

const code = "testOrderAction('NXABC123', 'mark_paid')";
const match = code.match(/^([A-Za-z_$][\w$]*)\s*\((.*)\)$/s);
const args = splitArgs(match[2]).map((token) => atom(token, null, {}));

console.log("fn name:", match[1]);
console.log("args parsed:", JSON.stringify(args));
if (match[1] !== "testOrderAction" || args[0] !== "NXABC123" || args[1] !== "mark_paid") {
    console.error("GAGAL: argumen tidak terbaca dengan benar");
    process.exit(1);
}
console.log("OK: data-csp-onclick dengan dua argumen string didukung.");
