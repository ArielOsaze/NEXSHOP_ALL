/*
  Perbaiki regtest yang punya deklarasi `root` GANDA.

  Penyebab: perbaikan otomatis sebelumnya menyisipkan
    const root = path.resolve(__dirname, "..");
  padahal berkas itu SUDAH punya deklarasi sendiri (dengan bentuk berbeda,
  mis. `const root = path.join(__dirname, "..")`). Akibatnya:
    SyntaxError: Identifier 'root' has already been declared
  dan regtest MATI TOTAL -- terlihat seperti kegagalan kode.

  Perbaikan: hapus HANYA deklarasi yang duplikat (yang kedua dan
  seterusnya), biarkan yang pertama.
*/

const fs = require('fs');
const path = require('path');

const REG = path.resolve(__dirname, '..', 'regtest');
const RX = /^const\s+(root|ROOT)\s*=\s*path\.(resolve|join)\(__dirname,\s*["']\.\.["']\);\s*$/;

let n = 0;
for (const f of fs.readdirSync(REG).filter((x) => /^sim\d+_.*\.js$/.test(x))) {
    const p = path.join(REG, f);
    const baris = fs.readFileSync(p, 'utf8').split('\n');
    const idx = [];
    baris.forEach((l, i) => { if (RX.test(l.trim())) idx.push(i); });
    if (idx.length < 2) continue;

    // Buang semua kecuali yang pertama
    const buang = new Set(idx.slice(1));
    const baru = baris.filter((_, i) => !buang.has(i));
    fs.writeFileSync(p, baru.join('\n'));
    n++;
    console.log('  ' + f + ': ' + idx.length + ' deklarasi root -> 1');
}
console.log('\n  diperbaiki: ' + n + ' regtest');
