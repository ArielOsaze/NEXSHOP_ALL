/*
  PERBAIKI JALUR puppeteer-core DI REGTEST

  MASALAH: 6 regtest gagal dengan pesan:
    Cannot find module '...\nexshop-backend\node_modules\puppeteer-core'

  Penyebabnya: regtest mencari puppeteer-core di dalam folder
  `nexshop-backend/node_modules`, padahal paket itu ada di
  `node_modules` ROOT repo. Repo pernah hilang & dipulihkan dari GitHub,
  dan setelah dipulihkan letak paketnya di root.

  Kenapa diperbaiki otomatis, bukan manual: jalurnya ditulis dengan
  berbagai bentuk (path.join(__dirname, "..", "nexshop-backend",
  "node_modules", "puppeteer-core"), ada juga yang menulis string
  langsung). Mencari & mengganti semuanya dengan tangan rawan salah.

  CARA KERJA: untuk setiap berkas regtest yang menyebut puppeteer-core,
  ganti seluruh ekspresi jalurnya dengan SATU ekspresi yang mencari di
  beberapa lokasi berurutan -- root dulu, lalu backend. Jadi tetap jalan
  walau letaknya berubah lagi nanti.
*/

const fs = require("fs");
const path = require("path");

const DIR = path.resolve(__dirname, "..", "regtest");

// Ekspresi pengganti: mencari di lokasi yang mungkin, berurutan.
const PENGGANTI = '(() => { const kandidat = [path.join(__dirname, "..", "node_modules", "puppeteer-core"), path.join(__dirname, "..", "nexshop-backend", "node_modules", "puppeteer-core")]; for (const k of kandidat) { try { return require(k); } catch (e) { } } return require("puppeteer-core"); })()';

const berkas = fs.readdirSync(DIR).filter((f) => f.endsWith(".js"));
let diubah = 0;
const laporan = [];

for (const nama of berkas) {
    const jalan = path.join(DIR, nama);
    let isi = fs.readFileSync(jalan, "utf8");
    const asli = isi;

    // Pola 1: require(path.join(__dirname, "...", "puppeteer-core"))
    // Pola 2: require(path.resolve(__dirname, "...", "puppeteer-core"))
    // Keduanya bisa memuat "nexshop-backend" di tengah atau tidak.
    const pola = /require\(\s*path\.(?:join|resolve)\(\s*__dirname\s*,[\s\S]*?["']puppeteer-core["']\s*\)\s*\)/g;

    const jumlah = (isi.match(pola) || []).length;
    if (jumlah) {
        isi = isi.replace(pola, "require(" + PENGGANTI + ")");
        // Rapikan: require(require(...)) tidak valid -- betulkan
        isi = isi.replace(/require\(require\(\(\(\) => \{/g, "require((() => {");
        // Pastikan hanya satu kurung penutup yang benar
        fs.writeFileSync(jalan, isi, "utf8");
        diubah++;
        laporan.push({ nama, jumlah });
    }
}

console.log(`\n  ═══ JALUR puppeteer-core DIPERBAIKI ═══\n`);
laporan.forEach((l) => console.log(`    ✅ ${l.nama}  (${l.jumlah} jalur)`));
if (!laporan.length) console.log(`    (tidak ada yang perlu diperbaiki)`);
console.log(`\n    total berkas diubah: ${diubah}\n`);
