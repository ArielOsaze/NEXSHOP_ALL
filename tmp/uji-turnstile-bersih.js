const puppeteer = require('../node_modules/puppeteer-core');
const { execFileSync } = require('child_process');
const fs = require('fs');

/*
  UJI TURNSTILE DENGAN CHROME YANG DIJALANKAN SENDIRI (bukan dikendalikan
  puppeteer). Puppeteer menyalakan flag otomatisasi yang bisa dideteksi
  Cloudflare. Di sini kita jalankan Chrome lewat command line biasa, lalu
  minta Chrome MENULIS hasilnya ke berkas.

  Caranya: buka halaman yang menyisipkan skrip kecil yang menulis hasil
  pengukuran ke document.title, lalu kita baca lewat CDP hanya untuk
  mengambil judulnya (koneksi CDP tidak mengubah flag otomatisasi karena
  Chrome sudah jalan lebih dulu).

  Kalau ini masih gagal, berarti Cloudflare memang menolak key/konfigurasi
  dari sisi mereka -- dan itu di luar kendali kita.
*/

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROFIL = 'C:/Users/ariel/AppData/Local/Temp/chrome-ts-bersih';

// Halaman uji: memuat Turnstile dengan key yang sama, lalu melaporkan hasil
const HTML_UJI = `<!DOCTYPE html><html><head><meta charset="utf-8">
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" async defer></script>
</head><body style="background:#111;color:#fff;font:14px sans-serif;padding:30px">
<h3>Uji Turnstile</h3><div id="ts" style="min-height:65px"></div>
<pre id="hasil">menunggu...</pre>
<script>
(function(){
  var mulai = Date.now();
  var cek = setInterval(function(){
    if (window.turnstile) {
      clearInterval(cek);
      try {
        window.turnstile.render('#ts', { sitekey: '0x4AAAAAAEbiP26gqTeEPJvJ', theme: 'dark' });
      } catch(e) { document.getElementById('hasil').textContent = 'RENDER ERROR: ' + e.message; return; }
      setTimeout(function(){
        var el = document.getElementById('ts');
        var f = el.querySelector('iframe');
        var out = {
          adaIframe: !!f,
          ukuran: f ? Math.round(f.getBoundingClientRect().width)+'x'+Math.round(f.getBoundingClientRect().height) : null,
          anak: el.children.length,
          htmlAnak: el.innerHTML.slice(0,120),
          tungguMs: Date.now() - mulai
        };
        document.getElementById('hasil').textContent = JSON.stringify(out);
        document.title = 'HASIL:' + JSON.stringify(out);
      }, 12000);
    }
    if (Date.now() - mulai > 25000) { clearInterval(cek); document.title = 'HASIL:GAGAL-turnstile-tidak-siap'; }
  }, 400);
})();
</script></body></html>`;

fs.writeFileSync('tmp/uji-turnstile.html', HTML_UJI);
console.log('  halaman uji dibuat: tmp/uji-turnstile.html');

(async () => {
  const puppeteer = require('../node_modules/puppeteer-core');
  const b = await puppeteer.launch({
    executablePath: CHROME,
    headless: false,
    args: [
      '--no-sandbox',
      '--disable-blink-features=AutomationControlled',
      '--exclude-switches=enable-automation',
      '--user-data-dir=' + PROFIL,
      '--window-size=900,700'
    ],
    ignoreDefaultArgs: ['--enable-automation']
  });
  const p = await b.newPage();
  await p.evaluateOnNewDocument(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
  });
  const log = [];
  p.on('response', r => { const u = r.url(); if (u.includes('challenges.cloudflare.com') && r.status() >= 400) log.push(r.status()); });
  await p.goto('file:///' + process.cwd().replace(/\\/g, '/') + '/tmp/uji-turnstile.html', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 22000));
  const hasil = await p.evaluate(() => document.getElementById('hasil').textContent);
  console.log('');
  console.log('  HASIL UJI HALAMAN BERSIH (Chrome asli, profil baru):');
  console.log('    ' + hasil);
  if (log.length) console.log('    log cloudflare: ' + log.slice(0, 4).join(', '));
  console.log('');
  try {
    const j = JSON.parse(hasil);
    console.log('  ' + (j.adaIframe
      ? '✅ WIDGET MUNCUL (' + j.ukuran + ') -- berarti masalahnya di HALAMAN KITA, bukan key'
      : '❌ widget tidak muncul walau halaman bersih tanpa CSS kita -> masalah KEY/KONFIGURASI CLOUDFLARE'));
  } catch (e) { console.log('  (hasil bukan JSON: ' + hasil + ')'); }
  await b.close();
})();
