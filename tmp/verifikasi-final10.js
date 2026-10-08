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
    const g = s => { const el = document.querySelector(s); if (!el) return null; const c = getComputedStyle(el); const r = el.getBoundingClientRect();
      const rad = parseFloat(c.borderTopLeftRadius)||0;
      return { w: Math.round(r.width), h: Math.round(r.height), rad, setengah: +(r.height/2).toFixed(1),
        PIL: rad >= r.height/2 - 0.5, bg: c.backgroundColor, teks: (el.textContent||'').trim().slice(0,20) }; };
    const out = {};

    // 1. SEMUA badge/lencana: pil atau kotak?
    out.lencana = {};
    ['.tv-brand-tag','.tv-badge-status','.tv-badge-tier','.tv-badge-role','.tv-widget-member-label'].forEach(s => { const x = g(s); if (x) out.lencana[s] = x; });

    // 2. SEMUA tombol: radius
    out.tombol = [];
    document.querySelectorAll('#sectionDashboard button, #sectionDashboard a[class*=btn]').forEach(el => {
      const r = el.getBoundingClientRect(); if (r.width < 20 || r.height < 10) return;
      const c = getComputedStyle(el); if (c.display === 'none') return;
      const rad = parseFloat(c.borderTopLeftRadius)||0;
      out.tombol.push({ cls: String(el.className).slice(0,30), w: Math.round(r.width), h: Math.round(r.height),
        rad, setengah: +(r.height/2).toFixed(1), PIL: rad >= r.height/2 - 0.5, teks: (el.textContent||'').trim().slice(0,18) });
    });

    // 3. MEMBER CODE: jarak ke ikon copy
    const mc = document.querySelector('.tv-widget-member-code');
    if (mc) { const anak = Array.from(mc.children).map(el => { const r = el.getBoundingClientRect(); return { tag: el.tagName, x: Math.round(r.left), kanan: Math.round(r.right), w: Math.round(r.width) }; });
      out.memberCode = { w: Math.round(mc.getBoundingClientRect().width), anak, gap: getComputedStyle(mc).gap }; }

    // 4. PANEL BERITA: ruang kosong di bawahnya
    const kb = Array.from(document.querySelectorAll('#view-dashboard .tv-section-card')).pop();
    const kt = document.querySelector('#view-dashboard .tv-section-card');
    if (kb && kt) { const rb = kb.getBoundingClientRect(); const rt = kt.getBoundingClientRect();
      out.panel = { transaksiH: Math.round(rt.height), beritaH: Math.round(rb.height),
        beritaBawah: Math.round(rb.bottom), transaksiBawah: Math.round(rt.bottom), selisih: Math.round(rt.bottom - rb.bottom) }; }

    // 5. JUDUL KARTU: Title Case vs sentence case
    out.judul = Array.from(document.querySelectorAll('#sectionDashboard .tv-section-title, #sectionDashboard .tv-security-title, #sectionDashboard .tv-widget-balance-label')).map(el => ({ cls: String(el.className).slice(0,24), teks: el.innerText.trim().slice(0,28), tt: getComputedStyle(el).textTransform }));
    return out;
  });

  console.log('  1. LENCANA — pil atau kotak?');
  Object.entries(d.lencana).forEach(([k,v]) => console.log('     ' + k.padEnd(24) + ' "' + v.teks.padEnd(20) + '" rad=' + String(v.rad).padStart(4) + ' h=' + String(v.h).padStart(3) + ' setengah=' + String(v.setengah).padStart(5) + ' -> ' + (v.PIL ? 'PIL' : 'KOTAK')));
  console.log('');
  console.log('  2. TOMBOL (' + d.tombol.length + ') — radius seragam?');
  d.tombol.forEach(x => console.log('     rad=' + String(x.rad).padStart(3) + ' h=' + String(x.h).padStart(3) + ' ' + (x.PIL ? 'PIL ' : '    ') + x.cls.padEnd(30) + ' "' + x.teks + '"'));
  const radSet = new Set(d.tombol.map(x => x.rad));
  console.log('     radius yang dipakai: ' + [...radSet].join(', ') + (radSet.size === 1 ? '  SERAGAM' : '  BEDA'));
  console.log('');
  console.log('  3. MEMBER CODE: ' + JSON.stringify(d.memberCode));
  console.log('');
  console.log('  4. PANEL: ' + JSON.stringify(d.panel));
  console.log('');
  console.log('  5. JUDUL:');
  d.judul.forEach(x => console.log('     transform=' + x.tt.padEnd(12) + ' "' + x.teks + '"'));
  await b.close();
})();
