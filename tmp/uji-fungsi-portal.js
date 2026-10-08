const puppeteer = require('../node_modules/puppeteer-core');

const PRODUK = { success:true, products:[
  { kode_produk:'MLBB-86', nama:'Diamond Mobile Legends 86 Diamonds', kategori:'Games', operator:'Mobile Legends', harga_normal:20000, harga_modal_reseller:19000, diskon_persen:5, item_icon:'https://nexshop.cloud/images/nexshop-logo.webp' },
  { kode_produk:'MLBB-172', nama:'Diamond Mobile Legends 172 Diamonds', kategori:'Games', operator:'Mobile Legends', harga_normal:40000, harga_modal_reseller:38000, diskon_persen:5, item_icon:'https://nexshop.cloud/images/nexshop-logo.webp' },
  { kode_produk:'MLBB-355', nama:'Diamond Mobile Legends 355 Diamonds', kategori:'Games', operator:'Mobile Legends', harga_normal:80000, harga_modal_reseller:76000, diskon_persen:5, item_icon:'https://nexshop.cloud/images/nexshop-logo.webp' },
  { kode_produk:'FF-70', nama:'Free Fire 70 Diamonds', kategori:'Games', operator:'Free Fire', harga_normal:10000, harga_modal_reseller:9500, diskon_persen:5, item_icon:'https://nexshop.cloud/images/nexshop-logo.webp' },
  { kode_produk:'TSEL-10', nama:'Pulsa Telkomsel 10.000', kategori:'Pulsa', operator:'Telkomsel', harga_normal:11000, harga_modal_reseller:10500, diskon_persen:5, item_icon:'https://nexshop.cloud/images/nexshop-logo.webp' }
], total:5 };

const KOSONG = { success:true, user:{ fullname:'Ariel Budi', email:'a@b.com', member_code:'M26001BQCNW46PT', balance:0, reseller_status:'approved', reseller_tier:{name:'Silver',discount_percent:2,code:'SILVER'} },
  metrics:{ today:{count:0,amount:0}, yesterday:{count:0,amount:0}, this_month:{count:0,amount:0}, last_month:{count:0,amount:0}, daily_chart:[] },
  security_indicator:{ ip_whitelist_active:false, webhook_configured:false, two_factor_active:false }, news: [] };

(async () => {
  const b = await puppeteer.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage(); await p.setCacheEnabled(false);
  await p.setViewport({ width: 1440, height: 900 });
  const err = [];
  p.on('pageerror', e => err.push(e.message.slice(0, 90)));
  p.on('console', m => { if (m.type() === 'error' && !m.text().includes('NaN')) err.push(m.text().slice(0, 90)); });
  await p.setRequestInterception(true);
  p.on('request', r => { const u = r.url();
    if (u.includes('/reseller/portal/products')) return r.respond({ status:200, contentType:'application/json', headers:{'Access-Control-Allow-Origin':'*'}, body: JSON.stringify(PRODUK) });
    if (u.includes('/reseller/portal/overview')) return r.respond({ status:200, contentType:'application/json', headers:{'Access-Control-Allow-Origin':'*'}, body: JSON.stringify(KOSONG) });
    if (/\/reseller\/portal\//.test(u)) return r.respond({ status:200, contentType:'application/json', headers:{'Access-Control-Allow-Origin':'*'}, body: JSON.stringify({ success:true, data:[] }) });
    r.continue(); });
  await p.goto('https://nexshop.cloud/portal-reseller?nc='+Date.now(), { waitUntil:'domcontentloaded', timeout:60000 });
  await p.waitForFunction(() => typeof window.switchConsoleView === 'function', { timeout:25000 });
  await new Promise(r=>setTimeout(r,2500));
  await p.evaluate(() => { sessionStorage.setItem('nexshop-reseller-token','t'); sessionStorage.setItem('nexshop-reseller-user', JSON.stringify({fullname:'Ariel Budi'})); prSembunyi('sectionAuth'); prTampil(document.getElementById('sectionDashboard'),'flex'); });
  await p.evaluate(() => switchConsoleView('view-products'));
  await new Promise(r=>setTimeout(r,6000));

  console.log('  ═══ UJI 1: SUB-KATEGORI (accordion) ═══');
  const nav = await p.evaluate(() => {
    const btn = document.querySelector('.tv-nav-more');
    const sub = document.getElementById('tvNavSecondary');
    return { adaTombol: !!btn, adaSub: !!sub, subHidden: sub ? sub.hidden : null,
      subDisplay: sub ? getComputedStyle(sub).display : '-',
      subItem: sub ? sub.querySelectorAll('[data-view]').length : 0 };
  });
  console.log('    .tv-nav-more ada: ' + nav.adaTombol + '  submenu ada: ' + nav.adaSub + ' item=' + nav.subItem);
  // klik "Lainnya"
  const btnPos = await p.evaluate(() => { const b = document.querySelector('.tv-nav-more'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; });
  if (btnPos) {
    await p.mouse.click(btnPos.x, btnPos.y);
    await new Promise(r=>setTimeout(r,1200));
    const terbuka = await p.evaluate(() => {
      const sub = document.getElementById('tvNavSecondary');
      const btn = document.querySelector('.tv-nav-more');
      if (!sub) return null;
      const c = getComputedStyle(sub); const r = sub.getBoundingClientRect();
      return { display: c.display, h: Math.round(r.height), aria: btn ? btn.getAttribute('aria-expanded') : null,
        itemTampil: Array.from(sub.querySelectorAll('[data-view]')).filter(el => getComputedStyle(el).display !== 'none').length };
    });
    console.log('    SETELAH KLIK "Lainnya": ' + JSON.stringify(terbuka));
    // klik sub-kategori
    const subPos = await p.evaluate(() => {
      const item = document.querySelector('#tvNavSecondary [data-view]');
      if (!item) return null;
      const r = item.getBoundingClientRect();
      return { x: r.left + r.width/2, y: r.top + r.height/2, view: item.getAttribute('data-view'), teks: item.textContent.trim().slice(0, 20) };
    });
    if (subPos) {
      await p.mouse.click(subPos.x, subPos.y);
      await new Promise(r=>setTimeout(r,1600));
      const setelahSub = await p.evaluate((v) => {
        const sub = document.getElementById('tvNavSecondary');
        const c = sub ? getComputedStyle(sub) : null;
        const aktif = document.querySelector('#tvNavSecondary [data-view].active, #tvNavSecondary [data-view].is-aktif');
        const view = document.getElementById(v);
        return { subDisplay: c ? c.display : '-', subH: sub ? Math.round(sub.getBoundingClientRect().height) : 0,
          subMasihTerbuka: c ? c.display !== 'none' && sub.getBoundingClientRect().height > 5 : false,
          itemAktif: aktif ? aktif.textContent.trim().slice(0, 18) : null,
          viewTampil: view ? getComputedStyle(view).display !== 'none' && !view.hidden : false };
      }, subPos.view);
      console.log('    KLIK sub "' + subPos.teks + '" (-> ' + subPos.view + '):');
      console.log('      ' + JSON.stringify(setelahSub));
      console.log('      submenu tetap terbuka? ' + (setelahSub.subMasihTerbuka ? '✅ YA (benar)' : '❌ TERTUTUP (bug)'));
      console.log('      view berpindah? ' + (setelahSub.viewTampil ? '✅ YA' : '❌ TIDAK'));
    }
  }

  console.log('');
  console.log('  ═══ UJI 2: TOMBOL FILTER KATEGORI ═══');
  const kat = await p.evaluate(() => Array.from(document.querySelectorAll('.tv-cat-tab-btn')).map(el => ({ teks: el.textContent.trim(), aktif: el.classList.contains('active'), idx: el.dataset.categoryIndex })));
  console.log('    kategori: ' + JSON.stringify(kat.slice(0, 5)));
  const posKat = await p.evaluate(() => { const els = document.querySelectorAll('.tv-cat-tab-btn'); if (els.length < 2) return null; const r = els[1].getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2, teks: els[1].textContent.trim() }; });
  if (posKat) {
    const sebelum = await p.evaluate(() => document.querySelectorAll('#tvProductsGridView .tv-product-card-item').length);
    await p.mouse.click(posKat.x, posKat.y);
    await new Promise(r=>setTimeout(r,1500));
    const sesudah = await p.evaluate(() => ({ jumlah: document.querySelectorAll('#tvProductsGridView .tv-product-card-item').length,
      aktif: document.querySelector('.tv-cat-tab-btn.active') ? document.querySelector('.tv-cat-tab-btn.active').textContent.trim() : null,
      label: document.getElementById('labelTotalFilteredProducts') ? document.getElementById('labelTotalFilteredProducts').textContent : '-' }));
    console.log('    klik kategori "' + posKat.teks + '": kartu ' + sebelum + ' -> ' + sesudah.jumlah + '  aktif=' + sesudah.aktif + '  label=' + sesudah.label);
  }

  console.log('');
  console.log('  ═══ UJI 3: PIL OPERATOR ═══');
  const posOp = await p.evaluate(() => { const els = document.querySelectorAll('.tv-operator-pill'); if (els.length < 2) return null; const r = els[1].getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2, teks: els[1].textContent.trim().replace(/\s+/g,' ').slice(0,24) }; });
  if (posOp) {
    const sebelum = await p.evaluate(() => document.querySelectorAll('#tvProductsGridView .tv-product-card-item').length);
    await p.mouse.click(posOp.x, posOp.y);
    await new Promise(r=>setTimeout(r,1500));
    const sesudah = await p.evaluate(() => ({ jumlah: document.querySelectorAll('#tvProductsGridView .tv-product-card-item').length,
      label: document.getElementById('labelTotalFilteredProducts') ? document.getElementById('labelTotalFilteredProducts').textContent : '-' }));
    console.log('    klik operator "' + posOp.teks + '": kartu ' + sebelum + ' -> ' + sesudah.jumlah + '  label=' + sesudah.label);
  }

  console.log('');
  console.log('  ═══ UJI 4: TOGGLE TAMPILAN (Grid/Tabel) ═══');
  const posToggle = await p.evaluate(() => {
    const btn = document.querySelector('#view-products [class*=table-btn], #view-products [data-product-view]');
    if (!btn) return null;
    const r = btn.getBoundingClientRect();
    return { x: r.left + r.width/2, y: r.top + r.height/2, teks: btn.textContent.trim().slice(0, 20) };
  });
  if (posToggle) {
    const sebelum = await p.evaluate(() => ({ grid: getComputedStyle(document.getElementById('tvProductsGridView')).display, tabel: getComputedStyle(document.getElementById('tvProductsTableView')).display }));
    await p.mouse.click(posToggle.x, posToggle.y);
    await new Promise(r=>setTimeout(r,1400));
    const sesudah = await p.evaluate(() => ({ grid: getComputedStyle(document.getElementById('tvProductsGridView')).display, tabel: getComputedStyle(document.getElementById('tvProductsTableView')).display }));
    console.log('    klik "' + posToggle.teks + '": grid ' + sebelum.grid + '->' + sesudah.grid + '  tabel ' + sebelum.tabel + '->' + sesudah.tabel);
  } else console.log('    (tombol toggle tidak ditemukan)');

  console.log('');
  console.log('  ═══ ERROR JS ═══');
  console.log('    ' + (err.length ? err.slice(0, 4).join(' | ') : '0 ✅'));
  await b.close();
})();
