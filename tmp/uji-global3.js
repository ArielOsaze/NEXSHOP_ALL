const puppeteer = require('../node_modules/puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

/*
  UJI DEFINITIF: apakah dashboard.js membuat fungsinya jadi global?

  Cara: buat server lokal kecil yang menyajikan berkas ASLI dari repo
  (bukan salinan), lalu muat HTML minimal yang hanya memuat dashboard.js.
  Tidak ada navigasi, tidak ada skrip lain, tidak ada bentrok.
*/

const ROOT = path.join(__dirname, '..', 'nexshop-frontend');

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/uji.html') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    return res.end('<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><div id="x"></div></body></html>');
  }
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); return res.end('404'); }
  const ext = path.extname(file);
  const tipe = ext === '.js' ? 'application/javascript' : ext === '.css' ? 'text/css' : 'text/plain';
  res.writeHead(200, { 'Content-Type': tipe });
  res.end(fs.readFileSync(file));
});

(async () => {
  await new Promise(r => server.listen(8791, r));
  const b = await puppeteer.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage();
  const err = [];
  p.on('pageerror', e => err.push(e.message.slice(0, 120)));

  await p.goto('http://127.0.0.1:8791/uji.html', { waitUntil:'domcontentloaded' });

  // dashboard.js memeriksa token di sessionStorage dan REDIRECT ke
  // /admin/login.html kalau tidak ada. Itu yang membunuh konteks ujian
  // sebelumnya. Pasang token palsu dulu supaya ia tidak navigasi.
  await p.evaluate(() => {
    try {
      sessionStorage.setItem('nexshop-admin-token', 'token-uji');
    } catch (e) {}
  });

  const hasil = await p.evaluate(async () => {
    const daftar = ['reseedKnowledgeBase','generateProductFaqs','loadTestOrders','verifyTestOrderAudit',
      'putusanReseller','showKtpCached','applyToFilter','bulkAutoMarkupTopupPrice','loadTopupProducts','switchConsoleView'];
    const muat = (src) => new Promise(resolve => {
      const s = document.createElement('script'); s.src = src;
      s.onload = () => resolve('ok'); s.onerror = () => resolve('gagal');
      document.head.appendChild(s);
    });

    // dashboard.js saja
    const r1 = await muat('/admin/js/dashboard.js');
    await new Promise(r => setTimeout(r, 900));
    const setelahDash = {};
    daftar.forEach(f => { setelahDash[f] = typeof globalThis[f]; });

    // lalu reseller.js
    const r2 = await muat('/admin/js/reseller.js');
    await new Promise(r => setTimeout(r, 900));
    const setelahReseller = {};
    daftar.forEach(f => { setelahReseller[f] = typeof globalThis[f]; });

    return { r1, r2, setelahDash, setelahReseller };
  });

  console.log('  muat dashboard.js : ' + hasil.r1);
  console.log('  muat reseller.js  : ' + hasil.r2);
  console.log('');
  console.log('  ═══ SETELAH dashboard.js ═══');
  Object.entries(hasil.setelahDash).forEach(([k,v]) => console.log('    ' + k.padEnd(26) + (v === 'function' ? '✅' : '❌ ' + v)));
  console.log('');
  console.log('  ═══ SETELAH + reseller.js ═══');
  Object.entries(hasil.setelahReseller).forEach(([k,v]) => console.log('    ' + k.padEnd(26) + (v === 'function' ? '✅' : '❌ ' + v)));
  console.log('');
  if (err.length) console.log('  error: ' + err.slice(0, 5).join(' | '));
  else console.log('  error: 0 ✅');
  await b.close();
  server.close();
})();
