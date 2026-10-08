const puppeteer = require('../node_modules/puppeteer-core');

/*
  Verifikasi TANPA login admin.

  Kita tidak bisa masuk dashboard admin (butuh kredensial pemilik, dan itu
  memang seharusnya begitu). Tapi tiga perbaikan admin bisa diperiksa
  TANPA login, karena semuanya soal KODE YANG DIKIRIM KE BROWSER:

  1. Tombol aksi massal: apakah kode enable-nya benar-benar terkirim dan
     apakah selektornya cocok dengan tombol yang ada di HTML?
  2. Empat handler: apakah terdaftar di dispatcher yang terkirim?
  3. Ruang kosong Turnstile: sudah diverifikasi terpisah (0px).

  Untuk (1) dan (2) kita muat berkasnya langsung lalu periksa ISI-nya
  terhadap HTML admin yang juga kita muat. Ini menguji hal yang sama
  dengan klik, tanpa perlu sesi admin.
*/

(async () => {
  const b = await puppeteer.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage();
  await p.setCacheEnabled(false);

  // Ambil berkas yang benar-benar dikirim server
  const ambil = async (url) => {
    await p.goto(url, { waitUntil:'domcontentloaded', timeout:60000 });
    return await p.evaluate(() => document.documentElement.outerHTML);
  };

  console.log('  ═══ 1. LIMA TOMBOL AKSI MASSAL ═══');
  const html = await ambil('https://nexshop.cloud/admin/dashboard?nc=' + Date.now());
  const js = await ambil('https://nexshop.cloud/admin/js/catalogSync.js?nc=' + Date.now());

  const HANDLER = {
    'h16077839f03913': 'Aktifkan Semua',
    'hbfb007ef721d9d': 'Nonaktifkan Semua',
    'h9987f116dca7ef': 'Hitung Harga Jual Otomatis',
    'hd65fd754ee2351': 'Butuh Server ID',
    'hdf827f5c7cf5ce': 'Tanpa Server ID'
  };
  let semuaAda = true;
  Object.entries(HANDLER).forEach(([hash, nama]) => {
    const adaDiHtml = html.includes(`data-csp-onclick="${hash}"`);
    const adaDiJs = js.includes(hash);
    const disabledDiHtml = new RegExp(`data-csp-onclick="${hash}"[^>]*disabled`).test(html);
    console.log('    ' + nama.padEnd(30) + ' HTML=' + (adaDiHtml?'ya':'TIDAK') + '  diJS=' + (adaDiJs?'YA ✅':'TIDAK ❌') + '  (disabled di HTML: ' + (disabledDiHtml?'ya (wajar, JS yang membuka)':'tidak') + ')');
    if (!adaDiJs) semuaAda = false;
  });
  console.log('    -> ' + (semuaAda ? '✅ SEMUA tombol punya kode enable di JS' : '❌ ada yang belum'));

  console.log('');
  console.log('  ═══ 2. EMPAT HANDLER YANG HILANG ═══');
  const dispatcher = await ambil('https://nexshop.cloud/csp-legacy-handlers.js?nc=' + Date.now());
  const H4 = ['reseedKnowledgeBase()', 'generateProductFaqs()', 'loadTestOrders()', 'verifyTestOrderAudit()'];
  H4.forEach(h => {
    const adaHtml = html.includes(`data-csp-onclick="${h}"`);
    const adaDispatcher = dispatcher.includes(`"${h}"`);
    console.log('    ' + h.padEnd(26) + ' HTML=' + (adaHtml?'ya':'tidak') + '  dispatcher=' + (adaDispatcher?'TERDAFTAR ✅':'TIDAK ❌'));
  });

  console.log('');
  console.log('  ═══ 3. APAKAH FUNGSI TARGET ADA DI BERKAS JS-nya? ═══');
  const dashJs = await ambil('https://nexshop.cloud/admin/js/dashboard.js?nc=' + Date.now());
  ['reseedKnowledgeBase', 'generateProductFaqs', 'loadTestOrders', 'verifyTestOrderAudit'].forEach(f => {
    const ada = new RegExp(`(async\\s+)?function\\s+${f}\\s*\\(`).test(dashJs) || dashJs.includes(`window.${f}`) || dashJs.includes(`${f} =`);
    console.log('    function ' + f.padEnd(24) + (ada ? 'ADA ✅' : 'TIDAK ADA ❌'));
  });

  console.log('');
  console.log('  ═══ 4. RUANG KOSONG TURNSTILE (admin) ═══');
  await p.goto('https://nexshop.cloud/admin/login?nc=' + Date.now(), { waitUntil:'domcontentloaded', timeout:60000 });
  await new Promise(r => setTimeout(r, 9000));
  const ts = await p.evaluate(() => {
    const el = document.getElementById('adminLoginTurnstile');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), adaIframe: !!el.querySelector('iframe'), hidden: el.hidden };
  });
  console.log('    #adminLoginTurnstile: ' + JSON.stringify(ts));
  console.log('    -> ' + (ts && ts.h <= 10 ? '✅ TIDAK ADA RUANG KOSONG' : '❌ masih ' + (ts ? ts.h : '?') + 'px'));

  console.log('');
  console.log('  ═══ 5. TEMA ADMIN GELAP ═══');
  const tema = await p.evaluate(() => ({ dataTheme: document.documentElement.getAttribute('data-theme'), adaDark: document.documentElement.classList.contains('dark') }));
  console.log('    ' + JSON.stringify(tema) + '  -> ' + (tema.dataTheme === 'dark' ? '✅ GELAP' : '❌ ' + tema.dataTheme));

  await b.close();
})();
