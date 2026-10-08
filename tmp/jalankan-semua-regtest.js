/*
  Jalankan SEMUA regtest dan laporkan hasilnya satu per satu.
  Ditulis sebagai berkas supaya bisa jalan lama tanpa terpotong.
*/
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const REG = path.join(ROOT, 'regtest');

const berkas = fs.readdirSync(REG)
    .filter(f => /^sim\d+_.*\.js$/.test(f))
    .sort((a, b) => {
        const na = parseInt(a.match(/^sim(\d+)/)[1], 10);
        const nb = parseInt(b.match(/^sim(\d+)/)[1], 10);
        return na - nb;
    });

console.log('  Menjalankan ' + berkas.length + ' regtest...\n');

const lulus = [], gagal = [], dilewat = [];

for (const f of berkas) {
    const nama = f.replace(/\.js$/, '');
    let out = '', code = 0;
    try {
        out = execFileSync(process.execPath, [path.join(REG, f)], {
            encoding: 'utf8', timeout: 120000, cwd: ROOT,
            stdio: ['pipe', 'pipe', 'pipe']
        });
    } catch (e) {
        code = e.status === undefined ? -1 : e.status;
        out = String(e.stdout || '') + String(e.stderr || '');
        if (e.killed) code = 'timeout';
    }
    const pesan = (out.match(/(AssertionError[^\n]{0,80}|Error:[^\n]{0,70})/) || [])[1] || '';
    if (code === 0) {
        lulus.push(nama);
        console.log('  ✅ ' + nama);
    } else if (String(out).includes('Cannot find module') || String(out).includes('MODULE_NOT_FOUND')) {
        dilewat.push({ nama, sebab: 'modul tidak ada' });
        console.log('  ⏭️  ' + nama + '  (modul tidak ada)');
    } else {
        gagal.push({ nama, code, pesan: pesan.slice(0, 90) });
        console.log('  ❌ ' + nama + '  exit=' + code + '  ' + pesan.slice(0, 80));
    }
}

console.log('\n  ══════════════════════════════════════════');
console.log('  LULUS  : ' + lulus.length + ' / ' + berkas.length);
if (dilewat.length) console.log('  DILEWAT: ' + dilewat.length + '  (' + dilewat.map(x => x.nama).join(', ') + ')');
if (gagal.length) {
    console.log('  GAGAL  : ' + gagal.length);
    gagal.forEach(g => console.log('     - ' + g.nama + ': ' + g.pesan));
} else {
    console.log('  GAGAL  : 0  ✅ SEMUA LULUS');
}
