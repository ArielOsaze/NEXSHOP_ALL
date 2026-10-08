const puppeteer = require('../node_modules/puppeteer-core');

const KOSONG = { success:true, user:{ fullname:'Ariel Budi', email:'arielbudi22@gmail.com', member_code:'M26001BQCNW46PT', balance:0, reseller_status:'approved', reseller_tier:{name:'Silver',discount_percent:2,code:'SILVER'} },
  metrics:{ today:{count:0,amount:0}, yesterday:{count:0,amount:0}, this_month:{count:0,amount:0}, last_month:{count:0,amount:0}, daily_chart:[] },
  security_indicator:{ ip_whitelist_active:false, webhook_configured:false, two_factor_active:false }, news: [] };

(async () => {
  const b = await puppeteer.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:'new', args:['--no-sandbox'] });

  // ── LOGIN: bedah isi kartu ──
  let p = await b.newPage(); await p.setCacheEnabled(false);
  await p.setViewport({ width: 1440, height: 900 });
  await p.goto('https://nexshop.cloud/portal-reseller?nc='+Date.now(), { waitUntil:'domcontentloaded', timeout:60000 });
  await p.waitForFunction(() => typeof window.switchConsoleView === 'function', { timeout:25000 });
  await new Promise(r=>setTimeout(r,6000));
  const d = await p.evaluate(() => {
    const kartu = document.querySelector('.tv-auth-card');
    if (!kartu) return null;
    const out = [];
    const telusur = (el, dalam) => {
      const r = el.getBoundingClientRect(); if (r.height < 2) return;
      const c = getComputedStyle(el);
      out.push({ dalam, tag: el.tagName, cls: String(el.className||'').slice(0,34), h: Math.round(r.height),
        mt: c.marginTop, mb: c.marginBottom, pt: c.paddingTop, pb: c.paddingBottom, gap: c.gap,
        teks: (el.textContent||'').replace(/\s+/g,' ').trim().slice(0,26) });
      if (dalam < 2) Array.from(el.children).forEach(ch => telusur(ch, dalam + 1));
    };
    telusur(kartu, 0);
    return { kartuH: Math.round(kartu.getBoundingClientRect().height), out };
  });
  console.log('  ══ KARTU LOGIN: ' + d.kartuH + 'px ══');
  d.out.forEach(x => console.log('    ' + '  '.repeat(x.dalam) + String(x.h).padStart(4) + 'px  ' + x.tag + '.' + x.cls.padEnd(34) + ' mt=' + x.mt.padEnd(8) + ' mb=' + x.mb.padEnd(8) + ' pt=' + x.pt.padEnd(7) + ' pb=' + x.pb.padEnd(7) + ' gap=' + x.gap.padEnd(8) + ' "' + x.teks + '"'));
  await p.close();

  // ── DASHBOARD: apa yang bikin 972px ──
  p = await b.newPage(); await p.setCacheEnabled(false);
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
  const e = await p.evaluate(() => {
    const main = document.querySelector('.tv-console-main');
    const out = [];
    const telusur = (el, dalam) => {
      const r = el.getBoundingClientRect(); if (r.height < 4) return;
      const c = getComputedStyle(el);
      out.push({ dalam, tag: el.tagName, cls: String(el.className||'').slice(0,32), h: Math.round(r.height), y: Math.round(r.top),
        mt: c.marginTop, mb: c.marginBottom, pt: c.paddingTop, pb: c.paddingBottom, gap: c.gap, teks: (el.textContent||'').replace(/\s+/g,' ').trim().slice(0,22) });
      if (dalam < 2) Array.from(el.children).forEach(ch => telusur(ch, dalam + 1));
    };
    telusur(main, 0);
    return { mainH: Math.round(main.getBoundingClientRect().height), out, dok: document.documentElement.scrollHeight };
  });
  console.log('');
  console.log('  ══ DASHBOARD: main=' + e.mainH + 'px  dokumen=' + e.dok + 'px ══');
  e.out.forEach(x => console.log('    ' + '  '.repeat(x.dalam) + String(x.h).padStart(4) + 'px  y=' + String(x.y).padStart(4) + '  ' + x.tag + '.' + x.cls.padEnd(32) + ' mt=' + x.mt.padEnd(8) + ' mb=' + x.mb.padEnd(8) + ' pt=' + x.pt.padEnd(7) + ' pb=' + x.pb.padEnd(7) + ' gap=' + x.gap.padEnd(8) + ' "' + x.teks + '"'));
  await p.close();

  await b.close();
})();
