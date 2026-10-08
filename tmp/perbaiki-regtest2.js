/*
  Perbaiki SEMUA regtest yang membaca `nexshop-frontend/portal-reseller.css`.

  BERKAS ITU SUDAH DIHAPUS (permintaan pemilik toko: "hapus total design
  lama"). Regtest yang membacanya MATI dengan ENOENT -- terlihat seperti
  kegagalan kode, padahal kodenya sudah benar.

  PENDEKATAN BARU: baca GABUNGAN semua CSS portal yang BENAR-BENAR DIMUAT
  halaman (dibaca dari <link> di portal-reseller.html). Jadi tidak
  bergantung pada satu nama berkas yang bisa dihapus.

  Variasi pola yang ditangani (semua ditemukan di repo):
    const portalCss = read('nexshop-frontend/portal-reseller.css');
    const portalCss = read("nexshop-frontend/portal-reseller.css");
    const portalCss = read("nexshop-frontend", "portal-reseller.css");
    const css = fs.readFileSync("nexshop-frontend/portal-reseller.css", "utf8");
    const css = fs.readFileSync(path.join(root, "nexshop-frontend", "portal-reseller.css"), "utf8");
    const css = fs.readFileSync(path.join(FRONTEND, "portal-reseller.css"), "utf8");
    read("nexshop-frontend/portal-reseller.css")  // inline di check(...)
*/

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const REG = path.join(ROOT, 'regtest');

const HELPER = `
// ── Gabungan SEMUA CSS portal yang BENAR-BENAR dimuat halaman ─────────────
// Regtest lama membaca satu berkas (portal-reseller.css) yang sudah dihapus
// bersama desain lama. Membaca gabungan dari <link> di HTML membuat uji ini
// tidak bergantung pada nama berkas tertentu, dan tetap menguji hal yang
// sama: apakah aturannya ADA di CSS yang dikirim ke browser.
function __bacaCssPortal() {
    const html = fs.readFileSync(path.join(__dirname, "..", "nexshop-frontend", "portal-reseller.html"), "utf8");
    const berkas = [...html.matchAll(/href="([^"]*portal-reseller[^"]*\\.css)[^"]*"/g)]
        .map((m) => m[1].replace(/^\\//, ""))
        .filter((v, i, a) => a.indexOf(v) === i);
    return berkas
        .map((f) => {
            const p = path.join(__dirname, "..", "nexshop-frontend", f);
            return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
        })
        .join("\\n");
}
`;

let n = 0;
const daftar = [];

for (const f of fs.readdirSync(REG).filter((x) => /^sim\d+_.*\.js$/.test(x))) {
    const p = path.join(REG, f);
    let s = fs.readFileSync(p, 'utf8');
    if (!s.includes('portal-reseller.css')) continue;
    if (s.includes('__bacaCssPortal')) continue;

    const asli = s;

    // 1. Bentuk `read("a", "b")` dan `read("a/b")`
    s = s.replace(/read\(\s*["']nexshop-frontend["']\s*,\s*["']portal-reseller\.css["']\s*\)/g, '__bacaCssPortal()');
    s = s.replace(/read\(\s*["']nexshop-frontend\/portal-reseller\.css["']\s*\)/g, '__bacaCssPortal()');

    // 2. Bentuk fs.readFileSync dengan path.join(..., "portal-reseller.css")
    s = s.replace(/fs\.readFileSync\(\s*path\.join\([^)]*["']portal-reseller\.css["']\s*\)\s*,\s*["']utf8["']\s*\)/g, '__bacaCssPortal()');
    // 3. Bentuk fs.readFileSync("nexshop-frontend/portal-reseller.css", "utf8")
    s = s.replace(/fs\.readFileSync\(\s*["']nexshop-frontend\/portal-reseller\.css["']\s*,\s*["']utf8["']\s*\)/g, '__bacaCssPortal()');

    if (s === asli) continue;

    // Sisipkan helper: cari baris `const root =`/`const ROOT =`/`const FRONTEND =`
    const m = s.match(/^const (root|ROOT|FRONTEND)\s*=.*$/m);
    if (m) {
        const idx = s.indexOf(m[0]) + m[0].length;
        s = s.slice(0, idx) + '\n' + HELPER + s.slice(idx);
    } else {
        const lastReq = s.lastIndexOf('require(');
        const akhir = s.indexOf('\n', lastReq) + 1;
        s = s.slice(0, akhir) + HELPER + s.slice(akhir);
    }

    fs.writeFileSync(p, s);
    n++;
    daftar.push(f);
}

console.log('  diperbaiki: ' + n + ' regtest');
daftar.forEach((f) => console.log('    ' + f));

// Sisa yang masih menyebut berkas itu (bukan pembacaan berkas, mis. cek nama di browser)
console.log('\n  sisa penyebutan (perlu diperiksa manual):');
let sisa = 0;
for (const f of fs.readdirSync(REG).filter((x) => /^sim\d+_.*\.js$/.test(x))) {
    const s = fs.readFileSync(path.join(REG, f), 'utf8');
    if (s.includes('portal-reseller.css') && !s.includes('__bacaCssPortal')) {
        const baris = s.split('\n').filter((l) => l.includes('portal-reseller.css'));
        console.log('    ' + f + ': ' + baris[0].trim().slice(0, 90));
        sisa++;
    }
}
if (!sisa) console.log('    (tidak ada)');
