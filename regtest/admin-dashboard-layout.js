"use strict";
// Fixture-only dashboard layout. No production auth or writes.
const assert = require('assert');
const puppeteer = require('../node_modules/puppeteer-core');
const {startFixtureServer} = require('./admin-redesign-fixture');
const path = require('path');
const fixture = startFixtureServer({role:'admin'});
(async () => {
  const f = await fixture;
  const browser = await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-sandbox']});
  try {
    const page = await browser.newPage();
    await page.evaluateOnNewDocument(() => { sessionStorage.setItem('nexshop-admin-token','fixture-only'); sessionStorage.setItem('nexshop_admin_pin_trusted','1'); });
    for (const width of [1440, 390]) {
      await page.setViewport({width,height:900,deviceScaleFactor:1});
      await page.goto(f.base+'/admin/dashboard.html',{waitUntil:'networkidle2'});
      await page.waitForFunction(() => document.querySelector('#adminGateOverlay')?.classList.contains('is-open'));
      const x = await page.evaluate(() => {
        const nav=document.querySelector('#sidebarNav');
        const box = sel => document.querySelector(sel)?.getBoundingClientRect();
        const hero=box('.dash-hero'), stats=box('.dash-stats'), a=box('.dashboard-activity'), t=box('.admin-workbench'), q=box('.dashboard-quick-actions');
        const cards=[...document.querySelectorAll('.dash-stats > .card')].map(n=>{const r=n.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),right:Math.round(r.right),width:Math.round(r.width)}});
        return {hero:{y:hero.y,right:hero.right},stats:{y:stats.y,right:stats.right},activity:{x:a.x,y:a.y,right:a.right},tasks:{x:t.x,y:t.y,right:t.right},quick:{y:q.y},cards,navOverflow:nav.scrollWidth-nav.clientWidth,navClipped:[...nav.querySelectorAll(':scope > li')].some(e=>e.getBoundingClientRect().right>nav.getBoundingClientRect().right+1),overflow:document.documentElement.scrollWidth-innerWidth,feedCount:document.querySelectorAll('#activityFeed').length};
      });
      assert.equal(x.feedCount,1,`satu feed aktivitas (${width})`);
      assert(x.overflow<=1,`overflow ${width}: ${x.overflow}`);
      assert(x.navOverflow<=1 && !x.navClipped,`sidebar clips ${width}: ${x.navOverflow}`);
      assert.equal(x.cards.length,4,`4 kartu statistik (${width})`);
      // Desain baru mengikuti acuan: TERANG dengan rail biru logo.
      // data-bs-theme tetap harus ikut tema, supaya utility Bootstrap tidak
      // merender terang di atas panel gelap saat operator memilih gelap.
      const tema = await page.evaluate(() => ({
        dataBs: document.documentElement.getAttribute('data-bs-theme'),
        dataTheme: document.documentElement.getAttribute('data-theme')
      }));
      assert.equal(tema.dataBs, tema.dataTheme, `data-bs-theme harus ikut tema (${JSON.stringify(tema)})`);
      assert.equal(tema.dataTheme, 'light', `dashboard admin dibuka terang seperti acuan, dapat: ${tema.dataTheme}`);
      if (width<992) await page.click('#mobileMenuToggle');
      const groups=await page.$$eval('#sidebarNav .sidebar-nav-group', els=>els.map(el=>el.classList.contains('is-open')));
      assert(groups.every(open=>!open),'menu groups should be collapsed initially');
      await page.$eval('[data-nav-group="catalog-sales"]', el=>el.click());
      assert.equal(await page.$eval('[data-nav-group="catalog-sales"]',el=>el.getAttribute('aria-expanded')),'true','category can be expanded');
      const expanded=await page.evaluate(() => {const nav=document.querySelector('#sidebarNav');return {overflow:nav.scrollWidth-nav.clientWidth,scrollable:nav.scrollHeight>nav.clientHeight,hidden:getComputedStyle(nav).scrollbarWidth==='none'};});
      assert(expanded.overflow<=1,`expanded sidebar clips ${width}`);
      assert(expanded.hidden,'sidebar scrollbar should be visually hidden');
      await page.$eval('[data-nav-group="catalog-sales"]', el=>el.click());
      if (width<992) await page.$eval('#sidebarCloseBtn',el=>el.click());
      // Urutan informasi: sapaan -> statistik -> pekerjaan -> aksi buat.
      assert(x.hero.y < x.stats.y,'banner sapaan harus di atas statistik');
      assert(x.stats.y < x.activity.y && x.stats.y < x.tasks.y,'statistik harus di atas area kerja');
      assert(x.activity.y < x.quick.y && x.tasks.y < x.quick.y,'aksi buat harus setelah pekerjaan operasional');
      assert.equal(await page.$eval('#dashboardUnreadNotif',el=>el.closest('.dash-hero')?.className),'dash-hero','jumlah notifikasi dibaca dari banner, bukan dari angka katalog');
      assert.equal(await page.$$eval('[data-admin-task]',els=>els.map(el=>el.dataset.adminTask).join(',')),'orders,approvals,topup','urutan antrean: pesanan, persetujuan, katalog');
      if (width===1440) {
        assert(Math.abs(x.activity.y-x.tasks.y)<6,`aktivitas dan antrean sejajar: ${JSON.stringify({a:x.activity.y,t:x.tasks.y})}`);
        assert(x.activity.right < x.tasks.x,'aktivitas dan antrean tidak bertumpuk');
        assert(x.cards[3].right <= x.stats.right+2,'kartu statistik terakhir harus muat');
      } else {
        assert(x.activity.y < x.tasks.y,'di ponsel aktivitas mendahului antrean');
      }
      await page.screenshot({path:path.join(__dirname,'admin-redesign-artifacts',`dashboard-reworked-${width}.png`)});
      console.log(`PASS admin-dashboard-layout ${width}px`,JSON.stringify({overflow:x.overflow,heroY:Math.round(x.hero.y),statsY:Math.round(x.stats.y),activityY:Math.round(x.activity.y),tasksY:Math.round(x.tasks.y)}));
    }
    assert(f.requests.every(r=>r.method==='GET'),'fixture received a mutation');
  } finally { await browser.close(); await new Promise(resolve=>f.server.close(resolve)); }
})().catch(e=>{console.error(e);process.exitCode=1});
