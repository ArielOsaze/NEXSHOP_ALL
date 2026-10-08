const puppeteer = require('../node_modules/puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

/*
  UJI: apakah 5 tombol aksi massal benar-benar TERBUKA?

  Pelajaran dari ujian sebelumnya:
  `catalogTotalMatched` dideklarasikan `let` di top-level catalogSync.js.
  `let` TIDAK menjadi properti window, jadi `window.catalogTotalMatched = 5`
  tidak mengubahnya. Ujian harus memakai jalur yang BENAR-BENAR menulis
  variabel itu.

  Cara paling andal: jalankan fungsi lewat eval di lingkup global yang sama.
  Karena catalogSync.js dimuat sebagai <script> klasik, `let` di top-level
  masuk ke "script scope" yang bisa dijangkau oleh <script> berikutnya
  (tapi TIDAK oleh window). Jadi kita sisipkan <script> KEDUA yang
  menulis variabelnya dan memanggil fungsinya -- itu meniru apa yang
  terjadi di produksi.
*/

const ROOT = path.join(__dirname, '..', 'nexshop-frontend');

const HTML = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>
<button data-csp-onclick="h16077839f03913" disabled>Aktifkan Semua</button>
<button data-csp-onclick="hbfb007ef721d9d" disabled>Nonaktifkan Semua</button>
<button data-csp-onclick="h9987f116dca7ef" disabled>Hitung Harga Jual Otomatis</button>
<button data-csp-onclick="hd65fd754ee2351" disabled>Butuh Server ID</button>
<button data-csp-onclick="hdf827f5c7cf5ce" disabled>Tanpa Server ID</button>
<span id="topupSelectedCount"></span>
<input type="checkbox" id="topupSelectAll">
<script src="/admin/js/catalogSync.js"></script>
<script>
  // Skrip ini berada di "script scope" yang SAMA dengan catalogSync.js,
  // jadi bisa menulis catalogTotalMatched dan memanggil fungsi internalnya.
  window.__uji = function (total) {
    catalogTotalMatched = total;
    catalogProducts = total > 0 ? [{ id: 1 }, { id: 2 }] : [];
    topupSelectedIds = new Set();
    updateTopupSelectedCount();
    return Array.from(document.querySelectorAll('button[data-csp-onclick]')).map(b => b.disabled);
  };
</script>
</body></html>`;

const server = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/uji.html') { res.writeHead(200, { 'Content-Type':'text/html' }); return res.end(HTML); }
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); return res.end('404'); }
  res.writeHead(200, { 'Content-Type': path.extname(file) === '.js' ? 'application/javascript' : 'text/plain' });
  res.end(fs.readFileSync(file));
});

(async () => {
  await new Promise(r => server.listen(8793, r));
  const b = await puppeteer.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage();
  const err = [];
  p.on('pageerror', e => err.push(e.message.slice(0, 110)));
  await p.goto('http://127.0.0.1:8793/uji.html', { waitUntil:'domcontentloaded' });
  await new Promise(r => setTimeout(r, 1200));

  const d = await p.evaluate(() => {
    const ada = typeof window.__uji;
    if (ada !== 'function') return { ada, sebelum: null };
    const sebelum = Array.from(document.querySelectorAll('button[data-csp-onclick]')).map(b => b.disabled);
    const ada5 = window.__uji(5);
    const kosong = window.__uji(0);
    return { ada, sebelum, ada5, kosong,
      tooltipAda: document.querySelector('button[data-csp-onclick]').title,
      tooltipKosong: (window.__uji(0), document.querySelector('button[data-csp-onclick]').title) };
  });

  const nama = ['Aktifkan Semua','Nonaktifkan Semua','Hitung Harga Jual','Butuh Server ID','Tanpa Server ID'];
  console.log('  tombol                | awal   | total=5  | total=0');
  console.log('  ----------------------+--------+----------+--------');
  if (d.sebelum) {
    nama.forEach((n, i) => console.log('  ' + n.padEnd(21) + ' | ' + String(d.sebelum[i]).padEnd(6) + ' | ' + String(d.ada5[i]).padEnd(8) + ' | ' + d.kosong[i]));
    console.log('');
    const terbuka = d.ada5.every(x => x === false);
    const tertutup = d.kosong.every(x => x === true);
    console.log('  ' + (terbuka ? '✅ 5 TOMBOL TERBUKA saat ada produk cocok' : '❌ masih disabled -- perbaikan GAGAL'));
    console.log('  ' + (tertutup ? '✅ kembali disabled saat 0 produk (wajar)' : '⚠️ tidak kembali disabled'));
    console.log('');
    console.log('  tooltip saat 0 produk: "' + d.tooltipKosong + '"');
  } else {
    console.log('  __uji tidak terpasang; catalogSync.js mungkin gagal dimuat.');
  }
  console.log('  error: ' + (err.length ? err.slice(0, 3).join(' | ') : '0 ✅'));
  await b.close();
  server.close();
})();
