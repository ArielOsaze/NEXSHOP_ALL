const puppeteer = require('../node_modules/puppeteer-core');

const KOSONG = { success:true, user:{ fullname:'Ariel Budi', email:'arielbudi22@gmail.com', member_code:'M26001BQCNW46PT', balance:0, reseller_status:'approved', reseller_tier:{name:'Silver',discount_percent:2,code:'SILVER'} },
  metrics:{ today:{count:0,amount:0}, yesterday:{count:0,amount:0}, this_month:{count:0,amount:0}, last_month:{count:0,amount:0}, daily_chart:[] },
  security_indicator:{ ip_whitelist_active:false, webhook_configured:false, two_factor_active:false }, news: [] };

(async () => {
  const b = await puppeteer.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:'new', args:['--no-sandbox'] });

  const periksa = async (p, label) => {
    const d = await p.evaluate(() => {
      const VIS = el => { const c = getComputedStyle(el); return c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity > 0.05; };
      const kapsul = [], kartu = [], radiusDipakai = {};
      document.querySelectorAll('body *').forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.width < 14 || r.height < 8) return;
        if (!VIS(el)) return;
        const c = getComputedStyle(el);
        const rad = parseFloat(c.borderTopLeftRadius) || 0;
        const h = r.height;
        if (rad > 0) { const k = Math.round(rad) + 'px'; radiusDipakai[k] = (radiusDipakai[k] || 0) + 1; }
        const adaWarna = c.backgroundColor !== 'rgba(0, 0, 0, 0)' || c.borderTopWidth !== '0px';
        if (adaWarna && rad > 0 && rad >= h / 2 - 0.5) {
          kapsul.push({ tag: el.tagName, cls: String(el.className||'').slice(0,44), rad: Math.round(rad), h: Math.round(h), w: Math.round(r.width), teks: (el.textContent||'').replace(/\s+/g,' ').trim().slice(0,24) });
        }
        const bw = parseFloat(c.borderTopWidth) || 0;
        const adaBg = c.backgroundColor !== 'rgba(0, 0, 0, 0)';
        if (adaBg && bw > 0 && r.width > 60 && r.height > 30) {
          kartu.push({ tag: el.tagName, cls: String(el.className||'').slice(0,44), w: Math.round(r.width), h: Math.round(r.height), rad: Math.round(rad), teks: (el.textContent||'').replace(/\s+/g,' ').trim().slice(0,28) });
        }
      });
      return { kapsul, kartu, radiusDipakai };
    });

    console.log('  ╔══ ' + label + ' ══╗');
    console.log('  KAPSUL/PIL: ' + d.kapsul.length + (d.kapsul.length === 0 ? '  BERSIH' : ''));
    d.kapsul.forEach(x => console.log('    ' + x.tag + '.' + x.cls.padEnd(42) + ' rad=' + String(x.rad).padStart(4) + ' h=' + String(x.h).padStart(3) + ' "' + x.teks + '"'));
    console.log('  KARTU (latar+garis): ' + d.kartu.length);
    d.kartu.forEach(x => console.log('    ' + x.tag + '.' + x.cls.padEnd(42) + ' ' + String(x.w).padStart(4) + 'x' + String(x.h).padStart(4) + ' rad=' + String(x.rad).padStart(3) + ' "' + x.teks + '"'));
    console.log('  RADIUS: ' + Object.entries(d.radiusDipakai).sort((a,b)=>b[1]-a[1]).map(([k,v])=>k+'×'+v).join('  '));
    console.log('');
    return d;
  };

  let p = await b.newPage(); await p.setCacheEnabled(false);
  await p.setViewport({ width: 1440, height: 900 });
  await p.goto('https://nexshop.cloud/portal-reseller?nc='+Date.now(), { waitUntil:'domcontentloaded', timeout:60000 });
  await p.waitForFunction(() => typeof window.switchConsoleView === 'function', { timeout:25000 });
  await new Promise(r=>setTimeout(r,6000));
  await periksa(p, 'HALAMAN LOGIN');
  await p.screenshot({ path: 'tmp/login-rapi.png' });
  await p.close();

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
  await periksa(p, 'DASHBOARD');
  await p.close();

  await b.close();
})();
