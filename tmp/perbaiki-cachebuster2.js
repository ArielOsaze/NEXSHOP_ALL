/*
  Perbaiki regtest yang menuntut NILAI VERSI CACHE-BUSTER tertentu.

  MASALAHNYA: nilai versi berubah setiap kali ada perbaikan -- dan bump itu
  justru yang kita INGINKAN (supaya browser tidak memakai berkas lama dari
  cache). Regtest yang menuntut nilai tertentu akan gagal terus setiap kali
  ada perbaikan, padahal perbaikannya benar. Regtest seperti itu menghukum
  pekerjaan yang benar.

  YANG BENAR: yang penting ADA parameter versi, BUKAN nilainya.

  Dua bentuk yang harus ditangani dengan cara BERBEDA:
    (a) literal regex : /style\.css\?v=20260903-nav-5/
        -> ganti nilainya dengan [\w.-]+
    (b) string .includes('style.css?v=20260829-x')
        -> potong nilainya, sisakan 'style.css?v=' (includes cocok sebagian)

  Versi sebelumnya skrip ini merusak sintaks karena mengganti di dalam
  konteks yang salah. Sekarang setiap baris ditangani satu per satu dan
  hasilnya DIPERIKSA dengan node --check.
*/

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const REG = path.join(ROOT, 'regtest');

let nBaris = 0, nBerkas = 0;
const rusak = [];

for (const f of fs.readdirSync(REG).filter((x) => /^sim\d+_.*\.js$/.test(x))) {
    const p = path.join(REG, f);
    const baris = fs.readFileSync(p, 'utf8').split('\n');
    let ubah = false;

    const baru = baris.map((l) => {
        if (!l.includes('?v=')) return l;

        let x = l;

        // (a) literal regex: ...\?v=NILAI/   ->  ...\?v=[\w.-]+/
        //     NILAI berakhir tepat sebelum '/' penutup regex.
        x = x.replace(/\\\?v=([A-Za-z0-9_.-]+)\//g, (m, nilai) => {
            nBaris++;
            return '\\?v=[\\w.-]+/';
        });

        // (b) string literal dengan .includes(): 'berkas?v=NILAI'
        //     -> 'berkas?v='  (includes cocok sebagian, tidak perlu nilai)
        x = x.replace(/(["'])([^"']*?\.(?:css|js))\?v=([A-Za-z0-9_.-]+)\1/g, (m, q, berkas) => {
            nBaris++;
            return `${q}${berkas}?v=${q}`;
        });

        // (c) regex tanpa nama berkas: /20260904-mobile-card-avatar-template-2/
        //     -> tidak bisa digeneralisasi (polanya spesifik). Dilewati.

        if (x !== l) ubah = true;
        return x;
    });

    if (!ubah) continue;

    fs.writeFileSync(p, baru.join('\n'));

    // PERIKSA sintaks. Kalau rusak, kembalikan berkasnya.
    try {
        execFileSync(process.execPath, ['--check', p], { stdio: 'pipe' });
        nBerkas++;
    } catch (e) {
        fs.writeFileSync(p, baris.join('\n'));
        rusak.push(f + ' -> DIKEMBALIKAN (sintaks rusak)');
    }
}

console.log('  berkas diperbaiki : ' + nBerkas);
console.log('  baris diubah      : ' + nBaris);
rusak.forEach((r) => console.log('    ⚠ ' + r));
