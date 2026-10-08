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

    // 1. FORMAT ANGKA: teks mentah tiap metrik
    out.angka = Array.from(document.querySelectorAll('.tv-stat-metric-values')).map(el => ({
      tanggal: (el.parentElement.querySelector('.tv-stat-metric-date')||{}).textContent?.trim(),
      nilai: el.textContent.replace(/\s+/g,' ').trim() }));

    // 2. IKON KEAMANAN: kelas + warna
    out.ikon = Array.from(document.querySelectorAll('.tv-security-link-item')).map(el => {
      const ik = el.querySelector('.tv-security-ikon');
      const svg = ik ? ik.querySelector('svg') : null;
      const c = ik ? getComputedStyle(ik) : null;
      const cs = svg ? getComputedStyle(svg) : null;
      return { teks: (el.textContent||'').trim().slice(0,24),
        kelasIkon: ik ? String(ik.className).replace('tv-security-ikon','').trim() : '-',
        warnaStroke: cs ? cs.stroke : '-', warnaIsi: cs ? cs.fill : '-',
        bentukSvg: svg ? (svg.querySelector('circle') ? 'lingkaran' : svg.querySelector('path') ? 'path' : '?') : '-',
        d: svg ? String(svg.innerHTML||'').slice(0,52) : '-' };
    });

    // 3. IKON COPY member code
    const cp = document.querySelector('.tv-widget-member-code svg');
    out.copy = cp ? (() => { const c = getComputedStyle(cp); const r = cp.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), stroke: c.stroke, opacity: c.opacity, warnaInduk: getComputedStyle(cp.parentElement).color }; })() : null;

    // 4. FORMAT BULAN: label metrik vs filter
    out.bulan = { metrik: Array.from(document.querySelectorAll('.tv-stat-metric-date')).map(e => e.textContent.trim()),
      filter: (document.getElementById('chartDateRangeLabel')||{}).textContent };

    // 5. KAPITALISASI badge
    out.badge = Array.from(document.querySelectorAll('.tv-brand-tag, .tv-badge-tier, .tv-badge-role')).map(el => ({ cls: String(el.className).slice(0,20), teks: (el.textContent||'').trim() }));

    // 6. TINGGI kartu Transaksi vs Berita
    const kt = document.querySelector('#view-dashboard .tv-section-card');
    const kb = Array.from(document.querySelectorAll('#view-dashboard .tv-section-card')).pop();
    out.tinggi = { transaksi: kt ? Math.round(kt.getBoundingClientRect().height) : null, berita: kb ? Math.round(kb.getBoundingClientRect().height) : null };

    // 7. TOMBOL REFRESH: bentuk
    const rf = document.querySelector('.tv-chart-controls-bar button');
    out.refresh = rf ? (() => { const c = getComputedStyle(rf); const r = rf.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), rad: c.borderTopLeftRadius, setengah: +(r.height/2).toFixed(1), PIL: parseFloat(c.borderTopLeftRadius) >= r.height/2 - 0.5 }; })() : null;

    // 8. PEMISAH middot
    const dot = document.querySelector('.tv-stat-nominal-pill');
    out.pemisah = dot ? (() => { const c = getComputedStyle(dot, '::before');
      return { isi: c.content, warna: c.color, ukuran: c.fontSize }; })() : null;
    return out;
  });

  console.log('  1. FORMAT ANGKA METRIK:');
  d.angka.forEach(x => console.log('     "' + String(x.tanggal).padEnd(26) + '" -> "' + x.nilai + '"'));
  console.log('');
  console.log('  2. IKON KEAMANAN (' + d.ikon.length + '):');
  d.ikon.forEach(x => console.log('     "' + x.teks.padEnd(24) + '" kelas=' + x.kelasIkon.padEnd(12) + ' stroke=' + String(x.warnaStroke).padEnd(20) + ' isi=' + String(x.warnaIsi).padEnd(20) + ' bentuk=' + x.bentukSvg));
  console.log('');
  console.log('  3. IKON COPY: ' + JSON.stringify(d.copy));
  console.log('  4. BULAN: metrik=' + JSON.stringify(d.bulan.metrik) + '  filter="' + d.bulan.filter + '"');
  console.log('  5. KAPITALISASI: ' + JSON.stringify(d.badge));
  console.log('  6. TINGGI: transaksi=' + d.tinggi.transaksi + '  berita=' + d.tinggi.berita);
  console.log('  7. REFRESH: ' + JSON.stringify(d.refresh));
  console.log('  8. PEMISAH: ' + JSON.stringify(d.pemisah));
  await b.close();
})();
