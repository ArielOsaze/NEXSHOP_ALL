const puppeteer = require('../node_modules/puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

/*
  UJI: apakah updateTopupSelectedCount() benar-benar membuka 5 tombol
  aksi massal?

  Tombol-tombol itu ADA di HTML dengan `disabled`. Kode yang kubuat
  memilihnya lewat `button[data-csp-onclick="<hash>"]` lalu set
  `.disabled = !adaYangCocok`.

  Ujian ini memuat catalogSync.js asli + HTML mini berisi 5 tombol
  dengan hash yang sama, lalu memanggil fungsinya dan memeriksa hasilnya.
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
  await new Promise(r => server.listen(8792, r));
  const b = await puppeteer.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage();
  const err = [];
  p.on('pageerror', e => err.push(e.message.slice(0, 110)));

  await p.goto('http://127.0.0.1:8792/uji.html', { waitUntil:'domcontentloaded' });

  const hasil = await p.evaluate(async () => {
    // PENTING: `catalogTotalMatched` dideklarasikan dengan `let` di
    // catalogSync.js. `let`/`const` di top-level TIDAK menjadi properti
    // window (beda dengan `var`/`function`). Jadi menulis
    // `window.catalogTotalMatched = 5` TIDAK mengubah variabel yang dibaca
    // fungsi -- dan itu membuat ujian pertama melaporkan "gagal" padahal
    // kodenya benar.
    //
    // Cara yang benar: panggil fungsi internal yang MEMANG menulis
    // variabelnya, atau jalankan fungsi di konteks yang sama.
    const muat = (src) => new Promise(resolve => {
      const s = document.createElement('script'); s.src = src;
      s.onload = () => resolve('ok'); s.onerror = () => resolve('gagal');
      document.head.appendChild(s);
    });
    const r = await muat('/admin/js/catalogSync.js');
    await new Promise(res => setTimeout(res, 800));

    const sebelum = Array.from(document.querySelectorAll('button[data-csp-onclick]')).map(b => b.disabled);
    const adaFungsi = typeof window.updateTopupSelectedCount;

    // Sisipkan skrip yang berjalan di lingkup yang sama dengan catalogSync.js
    // tidak mungkin dari luar. Jadi kita pakai fungsi yang MEMANG mengubah
    // catalogTotalMatched: renderBulkFilterPanel() menulis
    // `btn.disabled` untuk tombol bulk-filter, dan loadTopupProducts()
    // menulis catalogTotalMatched dari jawaban server.
    //
    // Untuk menguji logika enable-nya, kita panggil updateTopupSelectedCount
    // SETELAH memaksa catalogTotalMatched lewat jalur yang benar:
    // renderProductTable() memakai nilai itu, tapi yang menulisnya adalah
    // loadTopupProducts. Kita panggil loadTopupProducts dengan fetch
    // palsu.
    const fetchAsli = window.fetch;
    window.fetch = async (url) => {
      if (String(url).includes('/topup/admin/products')) {
        return { ok: true, json: async () => ({ products: [], total: 5 }) };
      }
      return fetchAsli.apply(window, arguments);
    };

    let sesudahAda = null, sesudahKosong = null;
    if (adaFungsi === 'function' && typeof window.loadTopupProducts === 'function') {
      try { await window.loadTopupProducts(); } catch (e) {}
      await new Promise(res => setTimeout(res, 400));
      sesudahAda = Array.from(document.querySelectorAll('button[data-csp-onclick]')).map(b => b.disabled);

      window.fetch = async (url) => {
        if (String(url).includes('/topup/admin/products')) {
          return { ok: true, json: async () => ({ products: [], total: 0 }) };
        }
        return fetchAsli.apply(window, arguments);
      };
      try { await window.loadTopupProducts(); } catch (e) {}
      await new Promise(res => setTimeout(res, 400));
      sesudahKosong = Array.from(document.querySelectorAll('button[data-csp-onclick]')).map(b => b.disabled);
    }
    window.fetch = fetchAsli;
    return { muat: r, adaFungsi, adaLoad: typeof window.loadTopupProducts, sebelum, sesudahAda, sesudahKosong };
  });

  console.log('  muat catalogSync.js: ' + hasil.muat);
  console.log('  updateTopupSelectedCount global? ' + hasil.adaFungsi);
  console.log('');
  const nama = ['Aktifkan Semua','Nonaktifkan Semua','Hitung Harga Jual','Butuh Server ID','Tanpa Server ID'];
  console.log('  tombol                | awal   | ada 5 produk | 0 produk');
  console.log('  ----------------------+--------+--------------+----------');
  nama.forEach((n, i) => {
    const a = hasil.sebelum[i], b1 = hasil.sesudahAda ? hasil.sesudahAda[i] : '?', c = hasil.sesudahKosong ? hasil.sesudahKosong[i] : '?';
    console.log('  ' + n.padEnd(21) + ' | ' + String(a).padEnd(6) + ' | ' + String(b1).padEnd(12) + ' | ' + c);
  });
  console.log('');
  if (hasil.sesudahAda) {
    const terbuka = hasil.sesudahAda.every(x => x === false);
    const tertutupLagi = hasil.sesudahKosong.every(x => x === true);
    console.log('  ' + (terbuka ? '✅ 5 tombol TERBUKA saat ada produk cocok' : '❌ masih ada yang disabled'));
    console.log('  ' + (tertutupLagi ? '✅ 5 tombol kembali disabled saat 0 produk (wajar)' : '⚠️ tidak kembali disabled'));
  }
  console.log('');
  console.log('  error: ' + (err.length ? err.slice(0, 3).join(' | ') : '0 ✅'));
  await b.close();
  server.close();
})();
