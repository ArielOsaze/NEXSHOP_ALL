const puppeteer = require('../node_modules/puppeteer-core');

const KOSONG = { success:true, user:{ fullname:'Ariel Budi', email:'arielbudi22@gmail.com', member_code:'M26001BQCNW46PT', balance:0, reseller_status:'approved', reseller_tier:{name:'Silver',discount_percent:2,code:'SILVER'} },
  metrics:{ today:{count:0,amount:0}, yesterday:{count:0,amount:0}, this_month:{count:0,amount:0}, last_month:{count:0,amount:0}, daily_chart:[] },
  security_indicator:{ ip_whitelist_active:false, webhook_configured:false, two_factor_active:false }, news: [] };

(async () => {
  const b = await puppeteer.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:'new', args:['--no-sandbox'] });

  const ukur = async (p, label, akar) => {
    const d = await p.evaluate((akar) => {
      const VIS = el => { const c = getComputedStyle(el); return c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity > 0.05; };
      const akarEl = document.querySelector(akar) || document.body;
      const kotak = [];
      akarEl.querySelectorAll('*').forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.width < 30 || r.height < 16) return;
        if (!VIS(el)) return;
        const c = getComputedStyle(el);
        // elemen "kegedean" = punya latar/garis DAN tinggi > 200px
        const ada = c.backgroundColor !== 'rgba(0, 0, 0, 0)' || c.borderTopWidth !== '0px';
        kotak.push({ tag: el.tagName, cls: String(el.className||'').slice(0,36),
          w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.top),
          ada, pad: c.paddingTop + '/' + c.paddingBottom, fs: c.fontSize,
          teks: (el.textContent||'').replace(/\s+/g,' ').trim().slice(0,34) });
      });
      // hitung total tinggi teks vs tinggi wadah untuk elemen tinggi
      const gede = kotak.filter(x => x.h >= 180 && x.ada).sort((a,b) => b.h - a.h);
      const de = document.documentElement;
      return { total: kotak.length, gede: gede.slice(0, 12), dok: de.scrollHeight, layar: de.clientHeight,
        semuaTinggi: kotak.filter(x => x.h >= 90 && x.ada).sort((a,b)=>b.h-a.h).slice(0,16) };
    }, akar);

    console.log('  ╔══ ' + label + ' ══╗');
    console.log('  dokumen=' + d.dok + 'px  layar=' + d.layar + 'px  scroll=' + (d.dok - d.layar) + 'px');
    console.log('  ELEMEN TINGGI >=90px yang punya latar/garis (' + d.semuaTinggi.length + '):');
    d.semuaTinggi.forEach(x => console.log('    ' + String(x.h).padStart(4) + 'px  ' + x.tag + '.' + x.cls.padEnd(36) + ' ' + String(x.w).padStart(4) + 'px  pad=' + x.pad.padEnd(11) + ' fs=' + x.fs.padEnd(7) + ' "' + x.teks + '"'));
    console.log('');
    return d;
  };

  // ── HALAMAN LOGIN ──
  let p = await b.newPage(); await p.setCacheEnabled(false);
  await p.setViewport({ width: 1440, height: 900 });
  await p.goto('https://nexshop.cloud/portal-reseller?nc='+Date.now(), { waitUntil:'domcontentloaded', timeout:60000 });
  await p.waitForFunction(() => typeof window.switchConsoleView === 'function', { timeout:25000 });
  await new Promise(r=>setTimeout(r,6000));
  await ukur(p, 'HALAMAN LOGIN', '#sectionAuth');
  await p.close();

  // ── DASHBOARD ──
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
  await ukur(p, 'DASHBOARD', '#view-dashboard');
  await p.close();

  await b.close();
})();
