/*
  UJI MENENTUKAN: apakah masalahnya SITE KEY kita, atau lingkungan uji?

  Cloudflare menerbitkan TEST KEY publik yang selalu berhasil dirender:
    1x00000000000000000000AA  -> selalu lolos
    2x00000000000000000000AB  -> selalu gagal (untuk uji penolakan)
    3x00000000000000000000FF  -> selalu interaktif

  Kalau TEST KEY bisa dirender di lingkungan ini TAPI key kita tidak,
  maka key kita memang bermasalah (dihapus/diganti/tidak cocok domain).

  Kalau TEST KEY juga tidak bisa dirender, maka lingkungan ujinya yang
  ditolak Cloudflare -- dan kita tidak bisa menyimpulkan apa pun soal key.

  Dijalankan dengan Chrome MURNI (--dump-dom), tanpa flag otomatisasi.
*/

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const buatHtml = (sitekey) => `<!DOCTYPE html><html><head><meta charset="utf-8">
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" async defer></script>
</head><body style="background:#111;padding:20px">
<div id="ts" style="min-height:70px"></div><pre id="h">MENUNGGU</pre>
<script>
(function(){
  var mulai = Date.now();
  var cek = setInterval(function(){
    if (window.turnstile) {
      clearInterval(cek);
      try { window.turnstile.render('#ts', { sitekey: '${sitekey}', theme: 'dark' }); }
      catch(e){ document.getElementById('h').textContent = 'HASILRENDER-ERROR ' + e.message; return; }
      setTimeout(function(){
        var el = document.getElementById('ts'); var f = el.querySelector('iframe');
        document.getElementById('h').textContent = 'HASIL' + JSON.stringify({
          adaIframe: !!f,
          ukuran: f ? Math.round(f.getBoundingClientRect().width)+'x'+Math.round(f.getBoundingClientRect().height) : null,
          teks: el.textContent.trim().slice(0,60)
        });
      }, 13000);
    }
    if (Date.now() - mulai > 26000) { clearInterval(cek); document.getElementById('h').textContent = 'HASILTIDAK-SIAP'; }
  }, 500);
})();
</script></body></html>`;

function uji(sitekey, nama) {
  const f = path.join(__dirname, 'uji-key.html');
  fs.writeFileSync(f, buatHtml(sitekey));
  let dom = '';
  try {
    dom = execFileSync(CHROME, [
      '--headless=new', '--disable-gpu', '--no-sandbox',
      '--user-data-dir=C:/Users/ariel/AppData/Local/Temp/chrome-key-' + sitekey.slice(0, 8),
      '--virtual-time-budget=24000', '--dump-dom',
      'file:///' + f.replace(/\\/g, '/')
    ], { encoding: 'utf8', timeout: 80000, maxBuffer: 20 * 1024 * 1024 });
  } catch (e) { /* diamkan */ }
  fs.unlinkSync(f);

  const m = dom.match(/HASIL(\{.*?\})/);
  if (m) {
    const h = JSON.parse(m[1]);
    return { nama, key: sitekey, adaIframe: h.adaIframe, ukuran: h.ukuran, teks: h.teks };
  }
  if (dom.includes('RENDER-ERROR')) return { nama, key: sitekey, error: (dom.match(/HASILRENDER-ERROR[^<]*/) || [''])[0] };
  return { nama, key: sitekey, adaIframe: false, catatan: 'tidak ada penanda HASIL' };
}

console.log('  ═══ UJI SITE KEY: TEST KEY RESMI vs KEY KITA ═══');
console.log('');

const hasil = [];
hasil.push(uji('1x00000000000000000000AA', 'TEST KEY (selalu lolos)'));
hasil.push(uji('2x00000000000000000000AB', 'TEST KEY (selalu gagal)'));
hasil.push(uji('0x4AAAAAAEbiP26gqTeEPJvJ', 'KEY KITA (dari server)'));

hasil.forEach(h => {
  console.log('  ' + h.nama.padEnd(28) + h.key.slice(0, 26).padEnd(28) +
    (h.error ? h.error : (h.adaIframe ? '✅ IFRAME MUNCUL ' + h.ukuran : '❌ tidak muncul' + (h.teks ? ' teks="' + h.teks + '"' : ''))));
});

console.log('');
console.log('  ═══ KESIMPULAN ═══');
const testLolos = hasil[0].adaIframe;
const testGagal = hasil[1].adaIframe;
const kita = hasil[2].adaIframe;

if (testLolos && !kita) {
  console.log('  ✅ TEST KEY bisa render, KEY KITA tidak.');
  console.log('     -> KEY KITA MEMANG BERMASALAH (dihapus/diganti di dashboard');
  console.log('        Cloudflare, atau domain nexshop.cloud tidak terdaftar di key itu).');
  console.log('     -> TINDAKAN: buat/ambil site key baru di dash.cloudflare.com');
  console.log('        -> Turnstile -> Add site -> domain nexshop.cloud,');
  console.log('        lalu perbarui TURNSTILE_SITE_KEY & TURNSTILE_SECRET_KEY');
  console.log('        di dashboard admin -> Pengaturan -> Login & Captcha.');
} else if (!testLolos && !testGagal && !kita) {
  console.log('  ⚠️  SEMUA key tidak bisa render, termasuk TEST KEY resmi.');
  console.log('     -> Lingkungan uji ini ditolak Cloudflare (headless / jaringan).');
  console.log('     -> Tidak bisa menyimpulkan apa pun soal key kita dari sini.');
  console.log('     -> Verifikasi harus dilakukan di browser biasa milikmu.');
} else if (kita) {
  console.log('  ✅ KEY KITA BISA RENDER di sini -- berarti masalahnya sudah hilang,');
  console.log('     atau memang hanya headless yang ditolak sebelumnya.');
} else {
  console.log('  Hasil campuran: test=' + testLolos + ' gagal=' + testGagal + ' kita=' + kita);
}
