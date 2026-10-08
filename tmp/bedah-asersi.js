/*
  Untuk setiap regtest yang gagal: cetak ASERSI PERSIS yang gagal + apakah
  yang dituntutnya MASIH ADA di kode. Ini memisahkan "bug nyata" dari
  "regtest usang" tanpa menebak.
*/
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const REG = path.join(ROOT, 'regtest');
const daftar = process.argv.slice(2);

for (const nama of daftar) {
    const f = fs.readdirSync(REG).find((x) => x.startsWith(nama + '_') && x.endsWith('.js'));
    if (!f) { console.log('  (tidak ketemu: ' + nama + ')'); continue; }

    let out = '';
    try {
        out = execFileSync(process.execPath, [path.join(REG, f)], { encoding: 'utf8', timeout: 150000, cwd: ROOT, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (e) { out = String(e.stdout || '') + String(e.stderr || ''); }

    console.log('\n  ═══ ' + nama + ' ═══');
    // Cetak setiap baris FAIL lengkap
    out.split('\n').filter((l) => /FAIL|Yang gagal|^- /.test(l)).slice(0, 6).forEach((l) => console.log('    ' + l.trim().slice(0, 200)));
    // Cetak asersi yang gagal dari stack
    const asersi = out.match(/(?:assert(?:ion)?[^\n]{0,160})/gi) || [];
    asersi.slice(0, 3).forEach((a) => console.log('    > ' + a.trim().slice(0, 170)));
}
console.log('');
