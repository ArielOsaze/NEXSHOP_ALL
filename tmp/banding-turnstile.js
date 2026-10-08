const puppeteer = require('../node_modules/puppeteer-core');

async function uji(b, url, nama, selector) {
  const p = await b.newPage();
  await p.setCacheEnabled(false);
  await p.setViewport({ width: 1440, height: 900 });
  const log = [];
  p.on('response', r => {
    const u = r.url();
    if (u.includes('challenges.cloudflare.com') && (r.status() >= 400 || u.includes('api.js'))) {
      log.push(r.status() + ' ' + u.split('/').slice(3, 6).join('/').slice(0, 50));
    }
  });
  p.on('requestfailed', r => {
    if (r.url().includes('cloudflare')) log.push('GAGAL ' + (r.failure() || {}).errorText + ' ' + r.url().split('/')[4]);
  });
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await new Promise(r => setTimeout(r, 11000));
  const d = await p.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return { ada: false };
    const r = el.getBoundingClientRect();
    const iframe = el.querySelector('iframe');
    const input = el.querySelector('input[name*="cf-turnstile"]');
    const st = document.querySelector(sel.replace('Turnstile', 'TurnstileStatus'));
    return {
      ada: true, hidden: el.hidden, w: Math.round(r.width), h: Math.round(r.height),
      adaIframe: !!iframe,
      iframeW: iframe ? Math.round(iframe.getBoundingClientRect().width) : 0,
      adaInput: !!input,
      status: st ? st.textContent.slice(0, 70) : '(tidak ada elemen status)',
      innerHTML: el.innerHTML.slice(0, 90)
    };
  }, selector);
  console.log('  ' + nama);
  console.log('    ' + JSON.stringify(d));
  if (log.length) console.log('    cloudflare: ' + log.slice(0, 4).join(' | '));
  await p.close();
  return d;
}

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: 'new', args: ['--no-sandbox']
  });
  const portal = await uji(b, 'https://nexshop.cloud/portal-reseller?nc=' + Date.now(), 'PORTAL (halaman akses)', '#resellerLoginTurnstile');
  console.log('');
  const admin = await uji(b, 'https://nexshop.cloud/admin/login?nc=' + Date.now(), 'ADMIN LOGIN', '#adminLoginTurnstile');
  console.log('');
  const pub = await uji(b, 'https://nexshop.cloud/login?nc=' + Date.now(), 'LOGIN PUBLIK', '#loginTurnstile');
  console.log('');
  console.log('  ═══ KESIMPULAN ═══');
  console.log('    portal  iframe: ' + portal.adaIframe);
  console.log('    admin   iframe: ' + admin.adaIframe);
  console.log('    publik  iframe: ' + pub.adaIframe);
  const adaYangBerhasil = portal.adaIframe || admin.adaIframe || pub.adaIframe;
  const adaYangGagal = !portal.adaIframe || !admin.adaIframe || !pub.adaIframe;
  console.log('    ' + (adaYangBerhasil && adaYangGagal ? '-> BEDA: ada yang berhasil, ada yang gagal => bug kita' : (adaYangBerhasil ? '-> SEMUA BERHASIL' : '-> SEMUA GAGAL => deteksi bot headless, bukan bug kita')));
  await b.close();
})();
