const puppeteer = require('../node_modules/puppeteer-core');

/*
  UJI ULANG DENGAN BENAR.

  Ujian sebelumnya SALAH: aku memuat dashboard.js di halaman login yang
  SUDAH punya login.js (juga mendeklarasikan `const API_BASE`). Itu
  membuat error "Identifier 'API_BASE' has already been declared" --
  dan error itu BUATANKU, bukan bug produksi.

  Di produksi, dashboard.html memuat dashboard.js SEKALI dan TIDAK memuat
  login.js. Jadi tidak ada bentrok.

  Ujian yang benar: muat dashboard.js di halaman KOSONG (tanpa skrip lain),
  lalu periksa apakah fungsinya jadi global.
*/

(async () => {
  const b = await puppeteer.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage();
  await p.setCacheEnabled(false);
  const err = [];
  p.on('pageerror', e => err.push(e.message.slice(0, 110)));

  // Halaman KOSONG di domain yang sama (tanpa skrip apa pun)
  await p.goto('about:blank');
  await p.goto('https://nexshop.cloud/404-halaman-kosong-uji?nc=' + Date.now(), { waitUntil:'domcontentloaded', timeout:60000 }).catch(() => {});
  await new Promise(r => setTimeout(r, 2000));

  const hasil = await p.evaluate(async () => {
    const daftarFungsi = ['reseedKnowledgeBase','generateProductFaqs','loadTestOrders','verifyTestOrderAudit',
      'putusanReseller','showKtpCached','applyToFilter','bulkAutoMarkupTopupPrice','loadTopupProducts','switchConsoleView'];

    // pastikan halaman benar-benar bersih dari skrip admin
    const skripAda = Array.from(document.querySelectorAll('script[src]')).map(s => s.src.split('/').pop().split('?')[0]);

    // muat HANYA dashboard.js
    const hasilMuat = await new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = '/admin/js/dashboard.js?uji=' + Date.now();
      s.onload = () => resolve('ok');
      s.onerror = () => resolve('gagal-muat');
      document.head.appendChild(s);
    });
    await new Promise(r => setTimeout(r, 1500));

    const setelah = {};
    daftarFungsi.forEach(f => { setelah[f] = typeof globalThis[f]; });
    return { skripAda, hasilMuat, setelah };
  });

  console.log('  skrip yang sudah ada di halaman: ' + JSON.stringify(hasil.skripAda));
  console.log('  hasil muat dashboard.js: ' + hasil.hasilMuat);
  console.log('');
  console.log('  ═══ FUNGSI SETELAH dashboard.js DIMUAT SENDIRIAN ═══');
  Object.entries(hasil.setelah).forEach(([k,v]) => console.log('    ' + k.padEnd(26) + (v === 'function' ? '✅ function' : '❌ ' + v)));
  const jadi = Object.values(hasil.setelah).filter(v => v === 'function').length;
  console.log('');
  console.log('  ' + jadi + ' / ' + Object.keys(hasil.setelah).length + ' jadi global');
  console.log('');
  if (err.length) console.log('  error: ' + err.slice(0, 4).join(' | '));
  else console.log('  error: 0 ✅');
  await b.close();
})();
