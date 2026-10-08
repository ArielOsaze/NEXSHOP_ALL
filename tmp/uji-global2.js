const puppeteer = require('../node_modules/puppeteer-core');

/*
  UJI: apakah fungsi dashboard.js jadi global saat dimuat sendiri?

  dashboard.js dimuat sebagai <script src> klasik (bukan module, bukan
  IIFE). Di script klasik, `function foo(){}` di top-level OTOMATIS jadi
  properti window. Jadi seharusnya ADA.

  Ujian ini memuat dashboard.js di halaman statis KOSONG (file://) supaya
  tidak ada skrip lain yang bentrok. Kita pakai domain https yang sama
  supaya path /admin/js/ bisa dimuat.
*/

(async () => {
  const b = await puppeteer.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage();
  await p.setCacheEnabled(false);
  const err = [];
  p.on('pageerror', e => err.push(e.message.slice(0, 110)));

  // Muat halaman yang TIDAK punya skrip admin sama sekali
  await p.goto('https://nexshop.cloud/csp-display.js?nc=' + Date.now(), { waitUntil:'domcontentloaded', timeout:60000 }).catch(() => {});
  await new Promise(r => setTimeout(r, 1500));

  const hasil = await p.evaluate(async () => {
    const daftarFungsi = ['reseedKnowledgeBase','generateProductFaqs','loadTestOrders','verifyTestOrderAudit',
      'putusanReseller','showKtpCached','applyToFilter','bulkAutoMarkupTopupPrice','loadTopupProducts','switchConsoleView'];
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
    return { hasilMuat, setelah, adaLoginJs: Array.from(document.querySelectorAll('script[src]')).some(s => s.src.includes('login.js')) };
  });

  console.log('  hasil muat: ' + hasil.hasilMuat + '   (login.js ikut termuat? ' + hasil.adaLoginJs + ')');
  console.log('');
  console.log('  ═══ FUNGSI SETELAH dashboard.js DIMUAT ═══');
  Object.entries(hasil.setelah).forEach(([k,v]) => console.log('    ' + k.padEnd(26) + (v === 'function' ? '✅ function' : '❌ ' + v)));
  const jadi = Object.values(hasil.setelah).filter(v => v === 'function').length;
  console.log('');
  console.log('  ' + jadi + ' / ' + Object.keys(hasil.setelah).length + ' jadi global');
  if (err.length) console.log('  error: ' + err.slice(0, 3).join(' | '));
  else console.log('  error: 0 ✅');
  await b.close();
})();
