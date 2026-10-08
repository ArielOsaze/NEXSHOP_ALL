const puppeteer = require('../node_modules/puppeteer-core');
const PRODUK = { success:true, products:Array.from({length:6}, (_,i) => ({ kode_produk:['MLBB-86','FF-70','TSEL-10','GARENA-50','PUBG-60','DANA-25'][i], nama:['Diamond Mobile Legends 86 Diamonds','Free Fire 70 Diamonds','Pulsa Telkomsel 10.000','Voucher Garena 50 Shell','UC PUBG 60 UC','Saldo DANA 25.000'][i], kategori:i<2?'Games':(i<3?'Pulsa':'Voucher'), operator:['Mobile Legends','Free Fire','Telkomsel','Garena','PUBG Mobile','DANA'][i], harga_normal:[20000,10000,11000,15000,13000,26000][i], harga_modal_reseller:[19000,9500,10500,14250,12350,24700][i], diskon_persen:5, item_icon:'https://nexshop.cloud/images/nexshop-logo.webp' })), total:6 };

(async () => {
  const b = await puppeteer.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage(); await p.setCacheEnabled(false);
  await p.setViewport({ width: 1440, height: 900 });
  await p.setRequestInterception(true);
  p.on('request', r => { const u = r.url();
    if (u.includes('/reseller/portal/products')) return r.respond({ status:200, contentType:'application/json', headers:{'Access-Control-Allow-Origin':'*'}, body: JSON.stringify(PRODUK) });
    if (/\/reseller\/portal\//.test(u)) return r.respond({ status:200, contentType:'application/json', headers:{'Access-Control-Allow-Origin':'*'}, body: JSON.stringify({ success:true, data:[] }) });
    r.continue(); });
  await p.goto('https://nexshop.cloud/portal-reseller?nc='+Date.now(), { waitUntil:'domcontentloaded', timeout:60000 });
  await p.waitForFunction(() => typeof window.switchConsoleView === 'function', { timeout:25000 });
  await new Promise(r=>setTimeout(r,2500));
  await p.evaluate(() => { sessionStorage.setItem('nexshop-reseller-token','t'); sessionStorage.setItem('nexshop-reseller-user', JSON.stringify({fullname:'Ariel Budi'})); prSembunyi('sectionAuth'); prTampil(document.getElementById('sectionDashboard'),'flex'); });
  await p.evaluate(() => switchConsoleView('view-products'));
  await new Promise(r=>setTimeout(r,6000));

  const d = await p.evaluate(() => {
    const g = (s, akar) => { const el = (akar || document).querySelector(s); if (!el) return null;
      const r = el.getBoundingClientRect(); const c = getComputedStyle(el);
      const rad = parseFloat(c.borderTopLeftRadius) || 0;
      return { w: Math.round(r.width), h: Math.round(r.height), rad, setengah: +(r.height/2).toFixed(1),
        PIL: rad > 0 && rad >= r.height/2 - 0.5, bg: c.backgroundColor, border: c.borderTopWidth,
        teks: (el.textContent||'').trim().replace(/\s+/g,' ').slice(0,26), fs: c.fontSize, align: c.textAlign }; };
    const out = {};

    // 1. Tag MITRA
    out.mitra = [];
    document.querySelectorAll('.tv-brand-tag, [class*=tier-badge], [class*=badge-role], [class*=role]').forEach(el => {
      const r = el.getBoundingClientRect(); if (r.width < 10) return;
      const c = getComputedStyle(el); const rad = parseFloat(c.borderTopLeftRadius)||0;
      out.mitra.push({ cls: String(el.className).slice(0,30), w: Math.round(r.width), h: Math.round(r.height), rad,
        setengah: +(r.height/2).toFixed(1), PIL: rad > 0 && rad >= r.height/2 - 0.5, teks: (el.textContent||'').trim().slice(0,14) });
    });

    // 2. Filter kategori & operator
    out.filter = [];
    document.querySelectorAll('#view-products [class*=pill], #view-products [class*=filter], #view-products [class*=tab], #view-products [class*=chip], #view-products [class*=operator]').forEach(el => {
      const r = el.getBoundingClientRect(); if (r.width < 14 || r.height < 10) return;
      const c = getComputedStyle(el);
      if (c.display === 'none' || c.visibility === 'hidden') return;
      const rad = parseFloat(c.borderTopLeftRadius)||0;
      const ada = c.backgroundColor !== 'rgba(0, 0, 0, 0)' || c.borderTopWidth !== '0px';
      if (!ada) return;
      out.filter.push({ cls: String(el.className).slice(0,34), w: Math.round(r.width), h: Math.round(r.height), rad,
        setengah: +(r.height/2).toFixed(1), PIL: rad > 0 && rad >= r.height/2 - 0.5, bg: c.backgroundColor, teks: (el.textContent||'').trim().slice(0,18) });
    });

    // 3. Judul vs subjudul
    out.judul = [];
    document.querySelectorAll('#view-products h1, #view-products h2, #view-products h3, #view-products [class*=title], #view-products [class*=subtitle], #view-products [class*=sub]').forEach(el => {
      const r = el.getBoundingClientRect(); if (r.height < 8 || r.width < 20) return;
      const c = getComputedStyle(el);
      out.judul.push({ cls: String(el.className||el.tagName).slice(0,30), fs: c.fontSize, fw: c.fontWeight, teks: (el.textContent||'').trim().slice(0,30), align: c.textAlign, lh: c.lineHeight });
    });

    // 4. Kotak besar di view-products
    out.kotak = [];
    document.querySelectorAll('#view-products > div, #view-products section, #view-products [class*=card], #view-products [class*=banner]').forEach(el => {
      const r = el.getBoundingClientRect(); if (r.width < 100 || r.height < 40) return;
      const c = getComputedStyle(el);
      if (c.display === 'none' || c.visibility === 'hidden') return;
      if (c.borderTopWidth === '0px' && c.backgroundColor === 'rgba(0, 0, 0, 0)') return;
      out.kotak.push({ cls: String(el.className||el.tagName).slice(0,34), w: Math.round(r.width), h: Math.round(r.height),
        border: c.borderTopWidth, rad: c.borderTopLeftRadius, bg: c.backgroundColor });
    });

    // 5. Tombol di banner verifikasi
    out.tombolBanner = [];
    document.querySelectorAll('#view-products button, #view-products a[class*=btn]').forEach(el => {
      const r = el.getBoundingClientRect(); if (r.width < 20 || r.height < 14) return;
      const c = getComputedStyle(el);
      if (c.display === 'none') return;
      out.tombolBanner.push({ cls: String(el.className).slice(0,32), w: Math.round(r.width), h: Math.round(r.height),
        rad: c.borderTopLeftRadius, bg: c.backgroundColor, fs: c.fontSize, teks: (el.textContent||'').trim().slice(0,22) });
    });

    return out;
  });

  console.log('  1. TAG MITRA / LENCANA (' + d.mitra.length + '):');
  d.mitra.forEach(x => console.log('     ' + String(x.w).padStart(4) + 'x' + String(x.h).padStart(3) + ' rad=' + String(x.rad).padStart(3) + ' setengah=' + String(x.setengah).padStart(5) + ' ' + (x.PIL ? 'PIL  ' : 'KOTAK') + ' "' + x.teks + '"  ' + x.cls));
  console.log('');
  console.log('  2. FILTER (' + d.filter.length + '):');
  d.filter.forEach(x => console.log('     ' + String(x.w).padStart(4) + 'x' + String(x.h).padStart(3) + ' rad=' + String(x.rad).padStart(3) + ' setengah=' + String(x.setengah).padStart(5) + ' ' + (x.PIL ? 'PIL  ' : 'KOTAK') + ' "' + x.teks + '"'));
  console.log('');
  console.log('  3. JUDUL/SUBJUDUL:');
  d.judul.slice(0,10).forEach(x => console.log('     fs=' + x.fs.padEnd(7) + ' fw=' + x.fw.padEnd(4) + ' align=' + x.align.padEnd(7) + ' lh=' + x.lh.padEnd(7) + ' ' + x.cls.padEnd(30) + ' "' + x.teks + '"'));
  console.log('');
  console.log('  4. KOTAK BESAR (' + d.kotak.length + '):');
  d.kotak.forEach(x => console.log('     ' + String(x.w).padStart(4) + 'x' + String(x.h).padStart(4) + ' border=' + x.border.padEnd(5) + ' rad=' + x.rad.padEnd(6) + ' ' + x.cls));
  console.log('');
  console.log('  5. TOMBOL (' + d.tombolBanner.length + '):');
  d.tombolBanner.slice(0,12).forEach(x => console.log('     ' + String(x.w).padStart(4) + 'x' + String(x.h).padStart(3) + ' rad=' + x.rad.padEnd(6) + ' fs=' + x.fs.padEnd(7) + ' bg=' + x.bg.padEnd(24) + ' "' + x.teks + '"'));
  await b.close();
})();
