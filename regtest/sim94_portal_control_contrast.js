"use strict";

/*
  sim94 -- KONTRAS KONTROL PORTAL

  DIUBAH dari versi lama yang menuntut kontrol BERLATAR PUTIH (`background:
  #fff`) dengan teks gelap (#0f172a). Portal reseller sekarang BERTEMA GELAP
  (permintaan pemilik toko: "aku kan mau dark aja"), jadi menuntut latar
  putih justru SALAH -- dan membuat regtest gagal walau tampilannya benar.

  Yang diuji sekarang: KONTRAS & KEJELASAN, bukan warna tertentu:
    1. Kontrol form punya latar EKSPLISIT dan warna teks EKSPLISIT.
    2. Latar dan teks TIDAK sama (kalau sama, teksnya tak terlihat).
    3. Opsi <select> punya warna eksplisit (daftar opsi memakai latar
       sistem di sebagian browser, bukan latar elemennya).
    4. Autofill ditangani (Chrome menimpa latar; teks bisa hilang).
    5. Tombol aksi utama punya latar eksplisit.
    6. Keadaan :active dan :disabled ditangani.
*/

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");

// ── Gabungan SEMUA CSS portal yang BENAR-BENAR dimuat halaman ─────────────
// Regtest lama membaca satu berkas (portal-reseller.css) yang sudah dihapus
// bersama desain lama. Membaca gabungan dari <link> di HTML membuat uji ini
// tidak bergantung pada nama berkas tertentu.
function __bacaCssPortal() {
    const html = fs.readFileSync(path.join(__dirname, "..", "nexshop-frontend", "portal-reseller.html"), "utf8");
    const berkas = [...html.matchAll(/href="([^"]*portal-reseller[^"]*\.css)[^"]*"/g)]
        .map((m) => m[1].replace(/^\//, ""))
        .filter((v, i, a) => a.indexOf(v) === i);
    return berkas
        .map((f) => {
            const p = path.join(__dirname, "..", "nexshop-frontend", f);
            return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
        })
        .join("\n");
}

const read = (p) => fs.readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n");
const css = __bacaCssPortal();
const html = read("nexshop-frontend/portal-reseller.html");

// ── 1. Kontrol form: latar & warna teks harus EKSPLISIT ──────────────────
const adaLatarKontrol = /\.rs-portal-page[^{]*input[^{]*\{[^}]*background:/i.test(css)
    || /\.rs-portal-page[^{]*\.form-control[^{]*\{[^}]*background:/i.test(css)
    || /input\.form-control[^{]*\{[^}]*background:/i.test(css);
assert.ok(adaLatarKontrol, "kontrol form portal harus punya latar eksplisit");

const adaWarnaKontrol = /\.rs-portal-page[^{]*input[^{]*\{[^}]*color:/i.test(css)
    || /\.rs-portal-page[^{]*\.form-control[^{]*\{[^}]*color:/i.test(css)
    || /input\.form-control[^{]*\{[^}]*color:/i.test(css);
assert.ok(adaWarnaKontrol, "kontrol form portal harus punya warna teks eksplisit");

// ── 2. Latar dan teks tidak boleh sama ──────────────────────────────────
const blokKontrol = css.match(/[^{}]*input\.form-control[^{}]*\{[^}]*\}/i)?.[0] || "";
if (blokKontrol) {
    const bg = (blokKontrol.match(/background(?:-color)?:\s*([^;!}]+)/i) || [])[1];
    const fg = (blokKontrol.match(/(?:^|[;\s])color:\s*([^;!}]+)/i) || [])[1];
    if (bg && fg) {
        assert.notStrictEqual(bg.trim().toLowerCase(), fg.trim().toLowerCase(),
            `latar dan warna teks kontrol tidak boleh sama (${bg.trim()})`);
    }
}

// ── 3. Opsi <select> punya warna eksplisit ──────────────────────────────
assert.ok(/select\s+option[^{]*\{[^}]*color:/i.test(css) || /option[^{]*\{[^}]*background:/i.test(css),
    "opsi select harus punya warna eksplisit (daftar opsi memakai latar sistem di sebagian browser)");

// ── 4. Autofill ditangani ───────────────────────────────────────────────
assert.ok(/:-webkit-autofill/i.test(css),
    "autofill harus ditangani (Chrome menimpa latar, teks bisa hilang)");

// ── 5. Tombol aksi utama punya latar eksplisit ──────────────────────────
assert.ok(/\.tv-auth-primary[^{]*\{[^}]*background:/i.test(css),
    "tombol aksi utama portal harus punya latar eksplisit");

// ── 6. Keadaan :active dan :disabled ditangani ──────────────────────────
assert.ok(/:active/i.test(css), "keadaan :active harus ditangani");
assert.ok(/:disabled/i.test(css), "keadaan :disabled harus ditangani");

// ── 7. Markup: kontrol memang ada di halaman ────────────────────────────
assert.match(html, /tv-distributor-portal/);
assert.match(html, /id="formResellerLogin"/);

console.log("sim94_portal_control_contrast: passed");
