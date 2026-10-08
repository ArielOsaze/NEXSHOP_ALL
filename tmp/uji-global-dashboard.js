const puppeteer = require('../node_modules/puppeteer-core');

/*
  UJI LANGSUNG: apakah fungsi-fungsi dashboard.js tersedia di globalThis
  saat dispatcher memanggilnya?

  dashboard.js dimuat sebagai <script src> BIASA (bukan module, bukan IIFE).
  Fungsi top-level di script klasik OTOMATIS menjadi properti window.
  Jadi seharusnya ADA.

  Tapi tunggu: apakah ada sesuatu yang membuatnya TIDAK ada? Mari buktikan
  dengan memuat dashboard.js sungguhan ke halaman kosong lalu periksa.
*/

(async () => {
  const b = await puppeteer.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage();
  await p.setCacheEnabled(false);

  const err = [];
  p.on('pageerror', e => err.push(e.message.slice(0, 100)));

  // Halaman kosong di domain yang sama supaya bisa memuat skrip relatif
  await p.goto('https://nexshop.cloud/admin/login?nc=' + Date.now(), { waitUntil:'domcontentloaded', timeout:60000 });
  await new Promise(r => setTimeout(r, 6000));

  // Muat dashboard.js secara manual, lalu periksa globalThis
  const hasil = await p.evaluate(async () => {
    const daftarFungsi = [
      'reseedKnowledgeBase', 'generateProductFaqs', 'loadTestOrders', 'verifyTestOrderAudit',
      'putusanReseller', 'showKtpCached', 'applyToFilter', 'bulkAutoMarkupTopupPrice',
      'loadTopupProducts', 'switchConsoleView'
    ];
    const sebelum = {};
    daftarFungsi.forEach(f => { sebelum[f] = typeof globalThis[f]; });

    // muat dashboard.js
    await new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = '/admin/js/dashboard.js?uji=' + Date.now();
      s.onload = () => resolve('ok');
      s.onerror = () => resolve('gagal');
      document.head.appendChild(s);
    });
    await new Promise(r => setTimeout(r, 1200));

    const sesudah = {};
    daftarFungsi.forEach(f => { sesudah[f] = typeof globalThis[f]; });
    return { sebelum, sesudah };
  });

  console.log('  ═══ SEBELUM dashboard.js dimuat ═══');
  Object.entries(hasil.sebelum).forEach(([k,v]) => console.log('    ' + k.padEnd(26) + v));
  console.log('');
  console.log('  ═══ SESUDAH dashboard.js dimuat ═══');
  Object.entries(hasil.sesudah).forEach(([k,v]) => console.log('    ' + k.padEnd(26) + (v === 'function' ? '✅ function' : '❌ ' + v)));
  console.log('');
  const jadi = Object.entries(hasil.sesudah).filter(([k,v]) => v === 'function').map(([k]) => k);
  console.log('  Jadi global: ' + jadi.length + ' / ' + Object.keys(hasil.sesudah).length);
  console.log('  ' + (jadi.length === Object.keys(hasil.sesudah).length
    ? '✅ SEMUA fungsi jadi global -- dashboard.js memang <script> klasik.\n     Artinya tombol dengan kode mentah SEHARUSNYA bekerja.\n     Kalau tidak, sebabnya BUKAN "fungsi tidak ada di globalThis".'
    : '❌ Ada yang TIDAK jadi global: ' + Object.entries(hasil.sesudah).filter(([k,v]) => v !== 'function').map(([k]) => k).join(', ')));
  console.log('');
  if (err.length) console.log('  error halaman: ' + err.slice(0, 3).join(' | '));
  await b.close();
})();
