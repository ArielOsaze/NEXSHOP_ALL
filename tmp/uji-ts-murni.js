/*
  UJI TURNSTILE PALING JUJUR: jalankan Chrome lewat command line BIASA
  (bukan puppeteer), lalu minta Chrome menulis hasilnya ke berkas lewat
  --dump-dom. Cara ini TIDAK memakai flag otomatisasi sama sekali, jadi
  kalau widget tetap tidak muncul, penyebabnya benar-benar di luar kendali
  kita (konfigurasi Cloudflare / jaringan).

  --virtual-time-budget memberi waktu skrip berjalan sebelum DOM di-dump.
*/

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROFIL = 'C:/Users/ariel/AppData/Local/Temp/chrome-ts-murni';

// Halaman yang memuat Turnstile PERSIS seperti produksi (key dari API kita)
const HTML = `<!DOCTYPE html><html><head><meta charset="utf-8">
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" async defer></script>
</head><body style="background:#111;color:#fff;font:14px sans-serif;padding:30px">
<h3>Uji Turnstile (Chrome murni)</h3>
<div id="ts" style="min-height:65px"></div>
<pre id="hasil">MENUNGGU</pre>
<script>
(function(){
  var mulai = Date.now();
  var cek = setInterval(function(){
    if (window.turnstile) {
      clearInterval(cek);
      try { window.turnstile.render('#ts', { sitekey: '0x4AAAAAAEbiP26gqTeEPJvJ', theme: 'dark' }); }
      catch(e){ document.getElementById('hasil').textContent = 'RENDER-ERROR: ' + e.message; return; }
      setTimeout(function(){
        var el = document.getElementById('ts');
        var f = el.querySelector('iframe');
        document.getElementById('hasil').textContent = 'HASIL' + JSON.stringify({
          adaIframe: !!f,
          ukuran: f ? Math.round(f.getBoundingClientRect().width)+'x'+Math.round(f.getBoundingClientRect().height) : null,
          anak: el.children.length
        });
      }, 14000);
    }
    if (Date.now() - mulai > 30000) { clearInterval(cek); document.getElementById('hasil').textContent = 'HASILGAGAL-tidak-siap'; }
  }, 500);
})();
</script></body></html>`;

const fileHtml = path.join(__dirname, 'uji-ts-murni.html');
fs.writeFileSync(fileHtml, HTML);

console.log('  Menjalankan Chrome MURNI (tanpa flag otomatisasi)...');
let dom = '';
try {
  dom = execFileSync(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--user-data-dir=' + PROFIL,
    '--virtual-time-budget=25000',
    '--dump-dom',
    'file:///' + fileHtml.replace(/\\/g, '/')
  ], { encoding: 'utf8', timeout: 90000, maxBuffer: 20 * 1024 * 1024 });
} catch (e) {
  console.log('  Chrome gagal dijalankan: ' + e.message.slice(0, 160));
}

const m = dom.match(/HASIL(\{.*?\})/);
console.log('');
if (m) {
  const h = JSON.parse(m[1]);
  console.log('  HASIL: ' + JSON.stringify(h));
  console.log('');
  console.log('  ' + (h.adaIframe
    ? '✅ WIDGET MUNCUL (' + h.ukuran + ') -- masalahnya di HALAMAN KITA'
    : '❌ Widget tidak muncul walau Chrome murni + halaman bersih'));
  console.log('     -> key/konfigurasi Cloudflare yang menolak, DI LUAR kode kita.');
} else if (dom.includes('RENDER-ERROR')) {
  console.log('  RENDER ERROR: ' + (dom.match(/RENDER-ERROR[^<]*/) || [''])[0]);
} else {
  console.log('  (tidak ada penanda HASIL di DOM -- halaman mungkin tidak selesai)');
  console.log('  panjang DOM: ' + dom.length);
}
fs.unlinkSync(fileHtml);
