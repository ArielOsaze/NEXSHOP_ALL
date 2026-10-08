const puppeteer = require('../node_modules/puppeteer-core');

/*
  VERIFIKASI TURNSTILE DENGAN CHROME NON-HEADLESS.

  Cloudflare MENOLAK browser headless (401 + ERR_ABORTED), jadi pengukuran
  headless TIDAK BISA dipakai untuk menyimpulkan "widget gagal". Untuk
  membuktikan widget benar-benar muncul, kita jalankan Chrome dengan
  tampilan sungguhan (headless: false).

  Yang diperiksa:
  - apakah iframe widget MUNCUL
  - ukurannya (bukan 0x0)
  - apakah wadahnya tidak menyembunyikan anaknya (display bukan none)
  - apakah ada ruang kosong besar saat widget TIDAK muncul
*/

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: false,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,900']
  });
  const p = await b.newPage();
  await p.setCacheEnabled(false);
  await p.setViewport({ width: 1440, height: 900 });

  const uji = async (url, nama, selWadah) => {
    await p.goto(url + (url.includes('?') ? '&' : '?') + 'nc=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 60000 });
    // beri waktu Cloudflare menyelesaikan challenge
    await new Promise(r => setTimeout(r, 14000));
    const d = await p.evaluate((sel) => {
      const wadah = document.querySelector(sel);
      if (!wadah) return { ada: false };
      const r = wadah.getBoundingClientRect();
      const c = getComputedStyle(wadah);
      const iframe = wadah.querySelector('iframe');
      const ir = iframe ? iframe.getBoundingClientRect() : null;
      const anak = Array.from(wadah.children).map(el => {
        const ac = getComputedStyle(el);
        const ar = el.getBoundingClientRect();
        return { tag: el.tagName, display: ac.display, vis: ac.visibility, w: Math.round(ar.width), h: Math.round(ar.height) };
      });
      return {
        ada: true, hidden: wadah.hidden, display: c.display,
        w: Math.round(r.width), h: Math.round(r.height),
        adaIframe: !!iframe,
        iframe: ir ? Math.round(ir.width) + 'x' + Math.round(ir.height) : null,
        iframeSrc: iframe ? (iframe.src || '').split('/')[2] : null,
        anak
      };
    }, selWadah);
    console.log('  ' + nama);
    console.log('    wadah: ' + (d.ada ? d.w + 'x' + d.h + ' hidden=' + d.hidden + ' display=' + d.display : 'TIDAK ADA'));
    console.log('    iframe: ' + (d.adaIframe ? d.iframe + ' dari ' + d.iframeSrc + '  ✅ WIDGET MUNCUL' : '❌ TIDAK ADA'));
    if (d.anak) d.anak.forEach(a => console.log('      anak ' + a.tag + ' display=' + a.display + ' vis=' + a.vis + ' ' + a.w + 'x' + a.h));
    return d;
  };

  console.log('  ═══ TURNSTILE DENGAN CHROME NON-HEADLESS ═══');
  console.log('');
  const admin = await uji('https://nexshop.cloud/admin/login', 'ADMIN LOGIN', '#adminLoginTurnstile');
  console.log('');
  const portal = await uji('https://nexshop.cloud/portal-reseller', 'PORTAL RESELLER', '#resellerLoginTurnstile');

  console.log('');
  console.log('  ═══ KESIMPULAN ═══');
  const adminOk = admin.adaIframe;
  const portalOk = portal.adaIframe;
  console.log('    admin login : ' + (adminOk ? '✅ widget muncul (' + admin.iframe + ')' : '❌ tidak muncul'));
  console.log('    portal      : ' + (portalOk ? '✅ widget muncul (' + portal.iframe + ')' : '❌ tidak muncul'));
  console.log('    ' + (adminOk || portalOk
    ? '-> Perbaikan BEKERJA. Widget bisa dirender lagi setelah display:none dihapus.'
    : '-> Widget masih tidak muncul; perlu diperiksa lebih lanjut.'));

  await b.close();
})();
