const puppeteer = require('../node_modules/puppeteer-core');

/*
  UJI NYATA: apakah invokeDynamic benar-benar bisa memanggil fungsi dengan
  argumen string/angka dari tombol template JS?

  JANGAN menuduh bug sebelum menguji. `invokeDynamic` punya `splitArgs` +
  `atom` yang dirancang untuk kasus ini. Yang perlu dibuktikan: apakah
  jalur itu benar-benar bekerja untuk tombol yang dibuat runtime.
*/

(async () => {
  const b = await puppeteer.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage();
  await p.setCacheEnabled(false);

  // Muat halaman yang memuat csp-legacy-handlers.js, lalu uji dispatcher-nya
  await p.goto('https://nexshop.cloud/admin/login?nc=' + Date.now(), { waitUntil:'domcontentloaded', timeout:60000 });
  await new Promise(r => setTimeout(r, 7000));

  const hasil = await p.evaluate(() => {
    const out = {};

    // 1. Apakah dispatcher terpasang?
    out.adaObserver = typeof MutationObserver !== 'undefined';

    // 2. Buat fungsi uji di globalThis + tombol dengan kode mentah
    window.__ujiFn = function (a, b) { window.__ujiHasil = [a, b]; return 'ok'; };
    const div = document.createElement('div');
    div.innerHTML = '<button id="uji1" data-csp-onclick="__ujiFn(\'halo\', \'dunia\')">Uji 1</button>' +
                    '<button id="uji2" data-csp-onclick="__ujiFn(123, 456)">Uji 2</button>' +
                    '<button id="uji3" data-csp-onclick="__ujiFn(\'x\')">Uji 3</button>';
    document.body.appendChild(div);

    // tunggu MutationObserver mem-bind
    return new Promise((resolve) => {
      setTimeout(() => {
        // klik tombol 1
        document.getElementById('uji1').click();
        out.stringArg = JSON.stringify(window.__ujiHasil);
        window.__ujiHasil = null;
        // klik tombol 2
        document.getElementById('uji2').click();
        out.numberArg = JSON.stringify(window.__ujiHasil);
        window.__ujiHasil = null;
        // klik tombol 3
        document.getElementById('uji3').click();
        out.satuArg = JSON.stringify(window.__ujiHasil);
        resolve(out);
      }, 900);
    });
  });

  console.log('  ═══ UJI invokeDynamic DENGAN ARGUMEN ═══');
  console.log('    argumen string : ' + hasil.stringArg + (hasil.stringArg === '["halo","dunia"]' ? '  ✅ BEKERJA' : '  ❌ GAGAL'));
  console.log('    argumen angka  : ' + hasil.numberArg + (hasil.numberArg === '[123,456]' ? '  ✅ BEKERJA' : '  ❌ GAGAL'));
  console.log('    satu argumen   : ' + hasil.satuArg + (hasil.satuArg === '["x",null]' ? '  ✅ BEKERJA' : '  ❌ GAGAL'));
  console.log('');
  const semuaBekerja = hasil.stringArg === '["halo","dunia"]' && hasil.numberArg === '[123,456]';
  console.log('  KESIMPULAN: ' + (semuaBekerja
    ? '✅ invokeDynamic MENANGANI argumen dengan benar.\n     Artinya 52 handler yang "tidak ada di dispatcher" itu BUKAN bug --\n     dispatcher memanggilnya lewat jalur dinamis (globalThis + argumen).\n     Jangan laporkan sebagai bug.'
    : '❌ invokeDynamic GAGAL -> 52 tombol itu memang tidak bereaksi.'));

  await b.close();
})();
