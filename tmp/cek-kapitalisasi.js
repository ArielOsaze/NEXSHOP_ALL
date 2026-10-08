const puppeteer = require('../node_modules/puppeteer-core');

const KOSONG = { success:true, user:{ fullname:'Ariel Budi', email:'arielbudi22@gmail.com', member_code:'M26001BQCNW46PT', balance:0, reseller_status:'approved', reseller_tier:{name:'Silver',discount_percent:2,code:'SILVER'} },
  metrics:{ today:{count:0,amount:0}, yesterday:{count:0,amount:0}, this_month:{count:0,amount:0}, last_month:{count:0,amount:0}, daily_chart:[] },
  security_indicator:{ ip_whitelist_active:false, webhook_configured:false, two_factor_active:false }, news: [] };

(async () => {
  const b = await puppeteer.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage(); await p.setCacheEnabled(false);
  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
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

  // innerText MENGHORMATI text-transform; textContent TIDAK.
  const d = await p.evaluate(() => {
    const ambil = sel => { const el = document.querySelector(sel); if (!el) return null;
      return { innerText: el.innerText.trim(), textContent: el.textContent.trim(), tt: getComputedStyle(el).textTransform }; };
    return {
      brandTag: ambil('.tv-brand-tag'),
      badgeTier: ambil('.tv-badge-tier'),
      badgeRole: ambil('.tv-badge-role'),
      badgeStatus: ambil('.tv-badge-status'),
      bulanMetrik: Array.from(document.querySelectorAll('.tv-stat-metric-date')).map(e => e.innerText.trim()),
      filter: (document.getElementById('chartDateRangeLabel')||{}).innerText
    };
  });

  console.log('  ═══ KAPITALISASI (innerText = yang BENAR-BENAR TAMPIL) ═══');
  ['brandTag','badgeTier','badgeRole','badgeStatus'].forEach(k => {
    if (d[k]) console.log('    ' + k.padEnd(12) + ' tampil="' + d[k].innerText.padEnd(22) + '" asli="' + d[k].textContent.padEnd(22) + '" transform=' + d[k].tt);
  });
  const tampil = ['brandTag','badgeTier','badgeRole'].map(k => d[k] && d[k].innerText).filter(Boolean);
  const semuaKapital = tampil.every(t => t === t.toUpperCase());
  console.log('    >>> semua kapital? ' + (semuaKapital ? 'YA -- SERAGAM ✅' : 'TIDAK: ' + tampil.join(' | ')));
  console.log('');
  console.log('  ═══ FORMAT BULAN ═══');
  console.log('    metrik : ' + JSON.stringify(d.bulanMetrik));
  console.log('    filter : "' + d.filter + '"');
  const singkat = d.bulanMetrik.every(t => /Okt|Sep|Jan|Feb|Mar|Apr|Mei|Jun|Jul|Agu|Nov|Des/.test(t) && !/Oktober|September/.test(t));
  console.log('    >>> semua singkat? ' + (singkat ? 'YA -- SERAGAM ✅' : 'TIDAK'));

  await p.evaluate(() => document.querySelectorAll('[class*=cookie]').forEach(e => e.remove()));
  await new Promise(r=>setTimeout(r,600));
  await p.screenshot({ path: 'tmp/FINAL3-dashboard.png' });
  await b.close();
})();
