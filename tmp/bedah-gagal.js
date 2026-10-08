/*
  Ringkas sisa regtest yang gagal: kelompokkan berdasarkan SEBAB, supaya
  bisa diperbaiki per kelompok -- bukan satu per satu.
*/
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const REG = path.join(ROOT, 'regtest');

const daftar = process.argv.slice(2);
if (!daftar.length) { console.log('  pakai: node tmp/bedah-gagal.js simA simB ...'); process.exit(1); }

const kelompok = {};

for (const nama of daftar) {
    const f = fs.readdirSync(REG).find((x) => x.startsWith(nama + '_') && x.endsWith('.js'));
    if (!f) { console.log('  (tidak ketemu: ' + nama + ')'); continue; }
    let out = '';
    try {
        out = execFileSync(process.execPath, [path.join(REG, f)], {
            encoding: 'utf8', timeout: 150000, cwd: ROOT, stdio: ['pipe', 'pipe', 'pipe']
        });
    } catch (e) {
        out = String(e.stdout || '') + String(e.stderr || '');
    }
    const pesan = (out.match(/AssertionError \[ERR_ASSERTION\]: ([^\n]{0,110})/) || [])[1]
        || (out.match(/Error: ([^\n]{0,110})/) || [])[1]
        || (out.match(/(RED|GAGAL)[^\n]{0,110}/) || [])[1]
        || '(tidak ada pesan)';

    // Kelompokkan berdasarkan kata kunci sebab
    let kunci = 'lain-lain';
    if (/ENOENT/.test(pesan)) kunci = 'berkas tidak ada';
    else if (/portal-reseller\.css|stylesheet|visual khusus/.test(pesan)) kunci = 'menuntut CSS lama';
    else if (/cache-buster|cache buster/.test(pesan)) kunci = 'menuntut versi cache lama';
    else if (/palet|platinum|titanium|gold|silver|metallic|neutral/.test(pesan)) kunci = 'menuntut palet warna lama';
    else if (/marker|placeholde|data-view|<h2>|regular expression/.test(pesan)) kunci = 'menuntut teks/markup lama';
    else if (/kolom|column|mobile|responsive/.test(pesan)) kunci = 'tata letak';

    if (!kelompok[kunci]) kelompok[kunci] = [];
    kelompok[kunci].push({ nama, pesan: pesan.slice(0, 100) });
}

console.log('');
for (const [kunci, items] of Object.entries(kelompok).sort((a, b) => b[1].length - a[1].length)) {
    console.log('  ═══ ' + kunci.toUpperCase() + ' (' + items.length + ') ═══');
    items.forEach((i) => console.log('    ' + i.nama + '\n        ' + i.pesan));
    console.log('');
}
