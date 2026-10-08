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
        const a=document.querySelector('.dashboard-activity').getBoundingClientRect(), t=document.querySelector('.admin-workbench').getBoundingClientRect(), m=document.querySelector('.dashboard-metrics-grid').getBoundingClientRect(), s=document.querySelector('.dashboard-snapshot').getBoundingClientRect(), q=document.querySelector('.dashboard-quick-actions').getBoundingClientRect();
        const cards=[...document.querySelectorAll('.dashboard-metrics-grid > .card')].map(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,width:r.width}});
        return {activity:{x:a.x,y:a.y,right:a.right},tasks:{x:t.x,y:t.y},quick:{y:q.y},metrics:{y:m.y,right:m.right},snapshot:{x:s.x,y:s.y,right:s.right},cards,navOverflow:nav.scrollWidth-nav.clientWidth,navClipped:[...nav.querySelectorAll(':scope > li')].some(e=>e.getBoundingClientRect().right>nav.getBoundingClientRect().right+1),overflow:document.documentElement.scrollWidth-innerWidth,feedCount:document.querySelectorAll('#activityFeed').length};
      });
      assert.equal(x.feedCount,1); assert(x.overflow<=1,`overflow ${width}: ${x.overflow}`);
      assert(x.navOverflow<=1 && !x.navClipped,`sidebar clips ${width}: ${x.navOverflow}`);
      // Dashboard admin sekarang GELAP sebagai bawaan (permintaan pemilik toko:
      // "aku kan mau dark aja"). Sebelumnya asersi ini menuntut 'light'.
      // Yang penting bukan warnanya, tapi bahwa tema DITERAPKAN secara
      // eksplisit dan Bootstrap ikut menyesuaikan (data-bs-theme) -- tanpa itu
      // utility bawaan Bootstrap tetap merender terang di atas panel gelap.
      const tema = await page.evaluate(() => ({
        dataBs: document.documentElement.getAttribute('data-bs-theme'),
        dataTheme: document.documentElement.getAttribute('data-theme')
      }));
      assert.equal(tema.dataBs, tema.dataTheme, `data-bs-theme harus ikut tema (${JSON.stringify(tema)})`);
      assert(['dark', 'light'].includes(tema.dataTheme), `tema harus eksplisit, dapat: ${tema.dataTheme}`);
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
      assert(x.tasks.y < x.activity.y,'operator tasks must precede activity');
      assert(x.activity.y < x.quick.y && x.snapshot.y < x.quick.y,'secondary creation actions must follow operational data');
      assert.equal(x.cards.length,4,'catalogue grid should contain only catalogue metrics');
      assert(x.cards[3].y < x.quick.y,'catalogue figures must precede secondary creation actions');
      assert.equal(await page.$eval('#dashboardUnreadNotif',el=>el.closest('.dashboard-secondary')?.className),'dashboard-secondary','unread notifications belong outside catalogue');
      assert.equal(await page.$$eval('[data-admin-task]',els=>els.map(el=>el.dataset.adminTask).join(',')),'orders,approvals,topup','operations lead, catalogue follows');
      if (width===1440) {
        assert(x.activity.y < x.snapshot.y,'activity should precede catalogue on desktop');
        assert(x.activity.right <= x.snapshot.right+2,'operational sections should align on desktop');
        assert(x.cards[3].right <= x.metrics.right+2,'last metric should fit grid');
      } else {
        assert(x.activity.y<x.metrics.y,'mobile activity should precede catalogue stats');
      }
      await page.screenshot({path:path.join(__dirname,'admin-redesign-artifacts',`dashboard-reworked-${width}.png`)});
      console.log(`PASS admin-dashboard-layout ${width}px`,JSON.stringify({overflow:x.overflow,activityY:x.activity.y,tasksY:x.tasks.y,metricsY:x.metrics.y}));
    }
    assert(f.requests.every(r=>r.method==='GET'),'fixture received a mutation');
  } finally { await browser.close(); await new Promise(resolve=>f.server.close(resolve)); }
})().catch(e=>{console.error(e);process.exitCode=1});
