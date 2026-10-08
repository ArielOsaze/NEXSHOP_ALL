const puppeteer = require('../node_modules/puppeteer-core');

const PRODUK = { success:true, products:[
  { kode_produk:'MLBB-86', nama:'Diamond Mobile Legends 86 Diamonds', kategori:'Games', operator:'Mobile Legends', harga_normal:20000, harga_modal_reseller:19000, diskon_persen:5, item_icon:'https://nexshop.cloud/images/nexshop-logo.webp' },
  { kode_produk:'MLBB-172', nama:'Diamond Mobile Legends 172 Diamonds', kategori:'Games', operator:'Mobile Legends', harga_normal:40000, harga_modal_reseller:38000, diskon_persen:5, item_icon:'https://nexshop.cloud/images/nexshop-logo.webp' },
  { kode_produk:'TSEL-10', nama:'Pulsa Telkomsel 10.000', kategori:'Pulsa', operator:'Telkomsel', harga_normal:11000, harga_modal_reseller:10500, diskon_persen:5, item_icon:'https://nexshop.cloud/images/nexshop-logo.webp' }
], total:3 };

const KOSONG = { success:true, user:{ fullname:'Ariel Budi', email:'a@b.com', member_code:'M26001BQCNW46PT', balance:0, reseller_status:'approved', reseller_tier:{name:'Silver',discount_percent:2,code:'SILVER'} },
  metrics:{ today:{count:0,amount:0}, yesterday:{count:0,amount:0}, this_month:{count:0,amount:0}, last_month:{count:0,amount:0}, daily_chart:[] },
  security_indicator:{ ip_whitelist_active:false, webhook_configured:false, two_factor_active:false }, news: [] };

const klikDanLihat = async (p, nama, dapatkanPosisi, periksa) => {
  const pos = await p.evaluate(dapatkanPosisi);
  if (!pos) { console.log('    ' + nama.padEnd(34) + ' (tombol tidak ada)'); return; }
  await p.mouse.click(pos.x, pos.y);
  await new Promise(r => setTimeout(r, 1600));
  const hasil = await p.evaluate(periksa);
  console.log('    ' + nama.padEnd(34) + hasil);
};

(async () => {
  const b = await puppeteer.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage(); await p.setCacheEnabled(false);
  await p.setViewport({ width: 1440, height: 900 });
  const err = [];
  p.on('pageerror', e => err.push(e.message.slice(0, 80)));
  p.on('console', m => { if (m.type() === 'error' && !m.text().includes('NaN')) err.push(m.text().slice(0, 80)); });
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
  await new Promise(r=>setTimeout(r,6500));

  console.log('  ═══ TOGGLE GRID / TABEL ═══');
  const toggle = await p.evaluate(() => {
    const kandidat = Array.from(document.querySelectorAll('#view-products button, #view-products a'));
    return kandidat.filter(el => /grid|tabel|rinci/i.test(el.textContent) || /grid|table/i.test(el.className))
      .map(el => { const r = el.getBoundingClientRect(); return { teks: el.textContent.trim().slice(0, 24), cls: String(el.className).slice(0, 34), x: r.left + r.width/2, y: r.top + r.height/2, w: Math.round(r.width) }; });
  });
  console.log('    tombol kandidat: ' + JSON.stringify(toggle));

  console.log('');
  console.log('  ═══ TABEL: apakah bisa tampil? ═══');
  const tabelUji = await p.evaluate(() => {
    const gv = document.getElementById('tvProductsGridView');
    const tv = document.getElementById('tvProductsTableView');
    if (typeof setProductDisplayMode === 'function') { setProductDisplayMode('table'); }
    const setelah = { grid: getComputedStyle(gv).display, tabel: getComputedStyle(tv).display,
      baris: document.querySelectorAll('#tvProductsTableBody tr').length };
    if (typeof setProductDisplayMode === 'function') { setProductDisplayMode('grid'); }
    return setelah;
  });
  console.log('    panggil setProductDisplayMode("table"): ' + JSON.stringify(tabelUji));

  console.log('');
  console.log('  ═══ SUB-VARIAN ═══');
  const sub = await p.evaluate(() => {
    const tabs = Array.from(document.querySelectorAll('.tv-subvariant-btn'));
    return { jumlah: tabs.length, teks: tabs.map(t => t.textContent.trim()).slice(0, 5) };
  });
  console.log('    sub-varian: ' + JSON.stringify(sub));

  console.log('');
  console.log('  ═══ TOMBOL BELI (buka overlay?) ═══');
  await klikDanLihat(p, 'klik "Beli" produk pertama',
    () => { const b = document.querySelector('#tvProductsGridView .tv-btn-buy'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; },
    () => { const ov = document.getElementById('portalPurchaseOverlay'); if (!ov) return 'overlay tidak ada di DOM';
      const c = getComputedStyle(ov); const r = ov.getBoundingClientRect();
      return 'overlay display=' + c.display + ' h=' + Math.round(r.height) + (c.display !== 'none' && r.height > 10 ? ' ✅ TERBUKA' : ' ❌ TIDAK TERBUKA'); });

  console.log('');
  console.log('  ═══ TOMBOL SALIN SKU ═══');
  await p.evaluate(() => { const ov = document.getElementById('portalPurchaseOverlay'); if (ov && typeof tutupPortalPurchase === 'function') tutupPortalPurchase(); });
  await new Promise(r=>setTimeout(r,900));
  await klikDanLihat(p, 'klik "Salin SKU"',
    () => { const b = document.querySelector('#tvProductsGridView [data-product-action="copy"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; },
    () => { const t = document.querySelector('.toast, [class*=toast], [class*=notif], [id*=Toast]'); return t ? 'notifikasi muncul: "' + t.textContent.trim().slice(0, 40) + '" ✅' : 'tidak ada notifikasi (mungkin pakai mekanisme lain)'; });

  console.log('');
  console.log('  ═══ TOMBOL AKSI LAIN DI view-products ═══');
  const aksi = await p.evaluate(() => {
    const out = [];
    document.querySelectorAll('#view-products button, #view-products a[class*=btn]').forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.width < 10 || r.height < 10) return;
      const c = getComputedStyle(el);
      if (c.display === 'none' || c.visibility === 'hidden') return;
      const teks = el.textContent.trim().replace(/\s+/g, ' ').slice(0, 26);
      if (!teks) return;
      out.push({ teks, w: Math.round(r.width), h: Math.round(r.height) });
    });
    return out;
  });
  aksi.forEach(x => console.log('    "' + x.teks.padEnd(28) + '" ' + x.w + 'x' + x.h));

  console.log('');
  console.log('  ═══ ERROR JS ═══');
  console.log('    ' + (err.length ? err.slice(0, 4).join(' | ') : '0 ✅'));
  await b.close();
})();
