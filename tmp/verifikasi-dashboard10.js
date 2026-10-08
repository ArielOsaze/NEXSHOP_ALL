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
      return { w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.top), bawah: Math.round(r.bottom), fs: c.fontSize, rad: parseFloat(c.borderTopLeftRadius)||0,
        setengah: +(r.height/2).toFixed(1), PIL: (parseFloat(c.borderTopLeftRadius)||0) >= r.height/2 - 0.5, gap: c.gap, mt: c.marginTop, mb: c.marginBottom }; };
    const out = {};
    // 1. AREA GRAFIK KOSONG
    out.grafik = g('.tv-chart-container');
    out.kartuTransaksi = g('#view-dashboard .tv-section-card');
    // 2. BADGE yang diklaim pil
    out.badge = {};
    ['.tv-brand-tag', '.tv-badge-status', '.tv-badge-tier', '.tv-badge-role'].forEach(s => { const el = document.querySelector(s); if (el) { const c = getComputedStyle(el); const r = el.getBoundingClientRect();
      out.badge[s] = { teks: (el.textContent||'').trim().slice(0,18), rad: parseFloat(c.borderTopLeftRadius)||0, h: Math.round(r.height), setengah: +(r.height/2).toFixed(1), PIL: (parseFloat(c.borderTopLeftRadius)||0) >= r.height/2 - 0.5 }; } });
    // 3. IKON KEAMANAN: alignment
    const ikon = [];
    document.querySelectorAll('.tv-security-link-item').forEach(el => { const r = el.getBoundingClientRect();
      const ik = el.querySelector('.tv-security-ikon'); const ikr = ik ? ik.getBoundingClientRect() : null;
      const tx = el.querySelector('span:last-child'); const txr = tx ? tx.getBoundingClientRect() : null;
      ikon.push({ h: Math.round(r.height), ikonX: ikr ? Math.round(ikr.left) : '-', ikonW: ikr ? Math.round(ikr.width) : '-',
        teksX: txr ? Math.round(txr.left) : '-', gapIkonTeks: (ikr && txr) ? Math.round(txr.left - ikr.right) : '-', teks: (el.textContent||'').trim().slice(0,22) }); });
    out.ikonKeamanan = ikon;
    // 4. JARAK "0 trx" ke label tanggal
    const nilai = document.querySelector('.tv-stat-metric-values');
    const tanggal = document.querySelector('.tv-stat-metric-date');
    out.metrik = { nilai: nilai ? { y: Math.round(nilai.getBoundingClientRect().top), h: Math.round(nilai.getBoundingClientRect().height) } : null,
      tanggal: tanggal ? { y: Math.round(tanggal.getBoundingClientRect().top), h: Math.round(tanggal.getBoundingClientRect().height), bawah: Math.round(tanggal.getBoundingClientRect().bottom) } : null,
      kolomGap: (() => { const k = document.querySelector('.tv-stat-metric-col'); return k ? getComputedStyle(k).gap : '-'; })() };
    // 5. TOMBOL REFRESH
    const rf = document.querySelector('.tv-chart-controls-bar button, .tv-chart-controls-bar .tv-btn');
    out.refresh = rf ? { w: Math.round(rf.getBoundingClientRect().width), h: Math.round(rf.getBoundingClientRect().height),
      bg: getComputedStyle(rf).backgroundColor, warna: getComputedStyle(rf).color } : null;
    return out;
  });

  console.log('  1. AREA GRAFIK KOSONG: ' + JSON.stringify(d.grafik));
  console.log('     kartu transaksi: ' + JSON.stringify(d.kartuTransaksi));
  console.log('     -> grafik ' + d.grafik.h + 'px dari kartu ' + d.kartuTransaksi.h + 'px = ' + Math.round(d.grafik.h/d.kartuTransaksi.h*100) + '%');
  console.log('');
  console.log('  2. BADGE (klaim "pil"):');
  Object.entries(d.badge).forEach(([k,v]) => console.log('     ' + k.padEnd(18) + ' "' + v.teks.padEnd(18) + '" rad=' + String(v.rad).padStart(4) + ' h=' + String(v.h).padStart(3) + ' setengah=' + String(v.setengah).padStart(5) + ' -> ' + (v.PIL ? 'PIL' : 'KOTAK')));
  console.log('');
  console.log('  3. IKON KEAMANAN (alignment):');
  d.ikonKeamanan.forEach(x => console.log('     tinggi=' + String(x.h).padStart(3) + ' ikonX=' + String(x.ikonX).padStart(4) + ' w=' + String(x.ikonW).padStart(3) + ' teksX=' + String(x.teksX).padStart(4) + ' gapIkonTeks=' + String(x.gapIkonTeks).padStart(3) + ' "' + x.teks + '"'));
  const gapSet = new Set(d.ikonKeamanan.map(x => x.gapIkonTeks));
  console.log('     gap seragam? ' + (gapSet.size === 1 ? 'YA (' + [...gapSet][0] + 'px)' : 'TIDAK: ' + [...gapSet].join(', ')));
  const xSet = new Set(d.ikonKeamanan.map(x => x.ikonX));
  console.log('     posisi ikon sejajar? ' + (xSet.size === 1 ? 'YA' : 'TIDAK: ' + [...xSet].join(', ')));
  console.log('');
  console.log('  4. JARAK NILAI -> LABEL TANGGAL: ' + JSON.stringify(d.metrik));
  if (d.metrik.nilai && d.metrik.tanggal) console.log('     jarak = ' + (d.metrik.nilai.y - d.metrik.tanggal.bawah) + 'px  (gap kolom=' + d.metrik.kolomGap + ')');
  console.log('');
  console.log('  5. TOMBOL REFRESH: ' + JSON.stringify(d.refresh));
  await b.close();
})();
