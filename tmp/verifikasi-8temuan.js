const puppeteer = require('../node_modules/puppeteer-core');

const KOSONG = { success:true, user:{ fullname:'Ariel Budi', email:'arielbudi22@gmail.com', member_code:'M26001BQCNW46PT', balance:0, reseller_status:'approved', reseller_tier:{name:'Silver',discount_percent:2,code:'SILVER'} },
  metrics:{ today:{count:0,amount:0}, yesterday:{count:0,amount:0}, this_month:{count:0,amount:0}, last_month:{count:0,amount:0}, daily_chart:[] },
  security_indicator:{ ip_whitelist_active:false, webhook_configured:false, two_factor_active:false }, news: [] };

(async () => {
  const b = await puppeteer.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage(); await p.setCacheEnabled(false);
  await p.setViewport({ width: 1440, height: 900 });
  await p.setRequestInterception(true);
  p.on('request', r => { const u = r.url();
    if (u.includes('/reseller/portal/overview')) return r.respond({ status:200, contentType:'application/json', headers:{'Access-Control-Allow-Origin':'*'}, body: JSON.stringify(KOSONG) });
    if (/\/reseller\/portal\//.test(u)) return r.respond({ status:200, contentType:'application/json', headers:{'Access-Control-Allow-Origin':'*'}, body: JSON.stringify({ success:true, data:[] }) });
    r.continue(); });
  await p.goto('https://nexshop.cloud/portal-reseller?nc='+Date.now(), { waitUntil:'domcontentloaded', timeout:60000 });
  await p.waitForFunction(() => typeof window.switchConsoleView === 'function', { timeout:25000 });
  await new Promise(r=>setTimeout(r,2500));
  await p.evaluate(() => { sessionStorage.setItem('nexshop-reseller-token','t'); sessionStorage.setItem('nexshop-reseller-user', JSON.stringify({fullname:'Ariel Budi'})); prSembunyi('sectionAuth'); prTampil(document.getElementById('sectionDashboard'),'flex'); });
  await p.evaluate(() => loadPortalOverview());
  await new Promise(r=>setTimeout(r,5000));

  const d = await p.evaluate(() => {
    const out = {};
    // 1. PUTIH MURNI: cari elemen yang warnanya >= 250 semua channel
    const putih = [];
    document.querySelectorAll('#sectionDashboard *').forEach(el => {
      const r = el.getBoundingClientRect(); if (r.width < 10 || r.height < 6) return;
      const c = getComputedStyle(el); if (c.display === 'none' || c.visibility === 'hidden') return;
      const t = (el.textContent||'').trim(); if (!t || el.children.length > 0) return;
      const m = c.color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (!m) return;
      if (+m[1] >= 250 && +m[2] >= 250 && +m[3] >= 250) putih.push({ cls: String(el.className||'').slice(0,26), warna: c.color, fs: c.fontSize, teks: t.slice(0,20) });
    });
    out.putih = putih;

    // 2. KAPITALISASI semua badge/label kecil
    out.kapital = Array.from(document.querySelectorAll('#sectionDashboard [class*=badge], #sectionDashboard [class*=tag], #sectionDashboard [class*=label], #sectionDashboard [class*=eyebrow]')).map(el => {
      const c = getComputedStyle(el);
      return { cls: String(el.className).slice(0,30), tampil: el.innerText.trim().slice(0,22), tt: c.textTransform };
    });

    // 3. TOMBOL DEPOSIT: solid atau outline?
    const dep = document.querySelector('.tv-btn-deposit-action');
    out.deposit = dep ? (() => { const c = getComputedStyle(dep); const r = dep.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), bg: c.backgroundColor, warna: c.color, border: c.borderTopWidth + ' ' + c.borderTopColor }; })() : null;

    // 4. TOMBOL REFRESH: aria-label
    const rf = document.querySelector('.tv-chart-controls-bar button');
    out.refresh = rf ? { ariaLabel: rf.getAttribute('aria-label') || '(TIDAK ADA)', title: rf.getAttribute('title') || '(TIDAK ADA)', teks: (rf.textContent||'').trim().slice(0,20) } : null;

    // 5. FOCUS RING: apakah ada outline saat fokus?
    const uji = document.querySelector('#btnDeposit, .tv-btn-deposit-action');
    let focusStyle = null;
    if (uji) { uji.focus(); const c = getComputedStyle(uji); focusStyle = { outline: c.outlineWidth + ' ' + c.outlineStyle + ' ' + c.outlineColor }; uji.blur(); }
    out.focus = focusStyle;
    return out;
  });

  console.log('  1. TEKS PUTIH MURNI (>= rgb(250,250,250)): ' + d.putih.length);
  d.putih.slice(0, 8).forEach(x => console.log('     ' + x.warna.padEnd(22) + ' fs=' + x.fs.padEnd(7) + ' ' + x.cls.padEnd(28) + ' "' + x.teks + '"'));
  console.log('');
  console.log('  2. KAPITALISASI:');
  d.kapital.slice(0, 10).forEach(x => console.log('     transform=' + x.tt.padEnd(12) + ' tampil="' + x.tampil.padEnd(22) + '" ' + x.cls));
  console.log('');
  console.log('  3. TOMBOL DEPOSIT: ' + JSON.stringify(d.deposit));
  console.log('  4. TOMBOL REFRESH: ' + JSON.stringify(d.refresh));
  console.log('  5. FOCUS RING: ' + JSON.stringify(d.focus));
  await b.close();
})();
