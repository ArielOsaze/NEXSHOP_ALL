/*
  Perbaiki 18 regtest yang membaca `nexshop-frontend/portal-reseller.css`.

  BERKAS ITU SUDAH DIHAPUS (permintaan pemilik toko: "hapus total design
  lama"). Regtest yang membacanya langsung MATI dengan ENOENT -- dan itu
  terlihat seperti kegagalan kode, padahal kodenya justru sudah benar.

  PENDEKATAN BARU: baca GABUNGAN semua CSS portal yang BENAR-BENAR DIMUAT
  halaman (dibaca dari <link> di portal-reseller.html). Jadi:
    - tidak bergantung pada satu berkas yang bisa dihapus/di-rename
    - ikut otomatis kalau nanti ada berkas CSS baru
    - tetap menguji hal yang sama: aturan itu ADA di CSS yang dikirim

  Pemetaan lama -> baru:
    const portalCss = read("nexshop-frontend", "portal-reseller.css");
  menjadi
    const portalCss = bacaCssPortal();
  dengan helper yang disisipkan di atasnya.
*/

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FRONTEND = path.join(ROOT, 'nexshop-frontend');

// Helper yang akan disisipkan ke tiap regtest
const HELPER = `
// ── Gabungan SEMUA CSS portal yang benar-benar dimuat halaman ──────────────
// Regtest lama membaca satu berkas (portal-reseller.css) yang sudah dihapus
// bersama desain lama. Membaca gabungan dari <link> di HTML membuat uji ini
// tidak bergantung pada nama berkas tertentu, dan tetap menguji hal yang
// sama: apakah aturannya ADA di CSS yang dikirim ke browser.
function __bacaCssPortal() {
    const html = fs.readFileSync(path.join(root, "nexshop-frontend", "portal-reseller.html"), "utf8");
    const berkas = [...html.matchAll(/href="([^"]*portal-reseller[^"]*\\.css)[^"]*"/g)]
        .map((m) => m[1].replace(/^\\//, ""))
        .filter((v, i, a) => a.indexOf(v) === i);
    return berkas
        .map((f) => {
            const p = path.join(root, "nexshop-frontend", f);
            return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
        })
        .join("\\n");
}
`;

const berkas = fs.readdirSync(path.join(ROOT, 'regtest'))
    .filter((f) => /^sim\\d+_.*\\.js$/.test(f));

let diperbaiki = 0;
const daftar = [];

for (const f of berkas) {
    const p = path.join(ROOT, 'regtest', f);
    let s = fs.readFileSync(p, 'utf8');
    if (!s.includes('portal-reseller.css')) continue;
    if (s.includes('__bacaCssPortal')) continue;

    // Ganti berbagai bentuk pembacaan berkas itu
    const pola = [
        /const portalCss = read\("nexshop-frontend", "portal-reseller\.css"\);/g,
        /const portalCss = read\('nexshop-frontend', 'portal-reseller\.css'\);/g,
        /const portalCss = fs\.readFileSync\(path\.join\([^)]*portal-reseller\.css[^)]*\)[^;]*;/g,
        /const portalCss = read\("nexshop-frontend",\s*"portal-reseller\.css"\s*\);/g
    ];
    let diganti = false;
    for (const rx of pola) {
        if (rx.test(s)) { s = s.replace(rx, 'const portalCss = __bacaCssPortal();'); diganti = true; }
    }
    if (!diganti) continue;

    // Sisipkan helper SETELAH blok require/konstanta awal.
    // Cari baris pertama yang mendefinisikan `const root =` atau `const ROOT =`.
    const m = s.match(/^const (root|ROOT)\s*=.*$/m);
    if (m) {
        const idx = s.indexOf(m[0]) + m[0].length;
        s = s.slice(0, idx) + '\n' + HELPER + s.slice(idx);
    } else {
        // tidak ada `root`, sisipkan setelah require terakhir
        const lastReq = s.lastIndexOf('require(');
        const akhir = s.indexOf('\n', lastReq) + 1;
        s = s.slice(0, akhir) + HELPER + s.slice(akhir);
    }

    fs.writeFileSync(p, s);
    diperbaiki++;
    daftar.push(f);
}

console.log('  diperbaiki: ' + diperbaiki + ' regtest');
daftar.forEach((f) => console.log('    ' + f));
