/*
  Perbaiki regtest yang menuntut NILAI VERSI CACHE-BUSTER tertentu.

  Pola yang salah:
      assert.match(index, /style\.css\?v=20260829-visual-regression-2/);

  Kenapa salah: nilai versi berubah SETIAP KALI kita memperbaiki sesuatu --
  dan bump itu justru yang kita INGINKAN (supaya browser tidak memakai CSS
  lama dari cache). Regtest yang menuntut nilai tertentu akan gagal terus
  setiap kali ada perbaikan, padahal perbaikannya benar. Ini "regtest yang
  menghukum pekerjaan yang benar".

  Pola yang benar: yang penting ADA parameter versi (supaya berkas tidak
  tersangkut cache lama), BUKAN nilainya.

  Ditangani:
    style.css?v=NILAI          -> /style\.css\?v=[\w.-]+/
    script.js?v=NILAI          -> /script\.js\?v=[\w.-]+/
    <berkas>.css?v=NILAI       -> pola umum
*/

const fs = require('fs');
const path = require('path');

const REG = path.resolve(__dirname, '..', 'regtest');
const BERKAS = fs.readdirSync(REG).filter((x) => /^sim\d+_.*\.js$/.test(x));

let nBerkas = 0, nGanti = 0;
const rincian = [];

for (const f of BERKAS) {
    const p = path.join(REG, f);
    let s = fs.readFileSync(p, 'utf8');
    const asli = s;

    // Ganti /nama.ekstensi?v=NILAI  ->  /nama.ekstensi\?v=[\w.-]+/
    // hanya di dalam literal regex (/.../) supaya tidak merusak string biasa
    s = s.replace(/\/([A-Za-z0-9_.-]+\.(?:css|js))\?v=([A-Za-z0-9_.-]+)\//g, (m, berkas) => {
        nGanti++;
        return `/${berkas.replace(/\./g, '\\.')}\\?v=[\\w.-]+/`;
    });

    // Bentuk string: '...css?v=NILAI' dipakai dengan .includes()
    s = s.replace(/(["'`])([^"'`]*\.(?:css|js))\?v=([A-Za-z0-9_.-]+)\1/g, (m, q, berkas) => {
        nGanti++;
        return `${q}${berkas}?v=`;
    });

    if (s !== asli) {
        fs.writeFileSync(p, s);
        nBerkas++;
        rincian.push(f);
    }
}

console.log('  berkas diperbaiki : ' + nBerkas);
console.log('  penggantian       : ' + nGanti);
rincian.forEach((f) => console.log('    ' + f));
