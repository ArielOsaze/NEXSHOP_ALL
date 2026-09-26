// Safe public read-only browser QA. LOCAL=1 overlays changed assets on the live origin.
const fs = require('fs'), path = require('path'), assert = require('assert');
const puppeteer = require('../nexshop-backend/node_modules/puppeteer-core');
const root = path.join(__dirname, '..', 'nexshop-frontend');
const out = process.env.QA_OUTPUT;
if (!out) throw Error('Set QA_OUTPUT to an existing artifact directory');
(async () => {
 const browser = await puppeteer.launch({executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true});
 try {
  for (const width of [360,390,768,1440]) {
   const page = await browser.newPage(); const errors=[], queries=[];
   page.on('pageerror', e => errors.push(e.message));
   await page.setViewport({width,height:900});
   await page.evaluateOnNewDocument(()=>localStorage.setItem('nexshop_cookie_consent','v1.all'));
   await page.setRequestInterception(true);
   page.on('request', async req => {
    const u=new URL(req.url());
    if (!['GET','HEAD','OPTIONS'].includes(req.method())) return req.abort();
    if(u.pathname.includes('/catalog/games') && u.searchParams.get('q')) queries.push(u.searchParams.get('q'));
    const local = u.pathname.startsWith('/topup/') ? 'index.html' : {'/':'index.html','/script.js':'script.js','/buyer-experience.css':'buyer-experience.css'}[u.pathname];
    if(process.env.LOCAL==='1' && u.hostname==='nexshop.cloud' && local) return req.respond({status:200,contentType:local.endsWith('.html')?'text/html':local.endsWith('.css')?'text/css':'application/javascript',body:fs.readFileSync(path.join(root,local))});
    return req.continue();
   });
   await page.goto('https://nexshop.cloud/',{waitUntil:'networkidle2',timeout:60000});
   const measures=await page.evaluate(()=>{
    const r=s=>document.querySelector(s).getBoundingClientRect();
    const a=r('.buyer-hero-actions a'), text=r('.buyer-hero-actions a > span');
    return {overflow:document.documentElement.scrollWidth-innerWidth,topupY:r('#topup').top,leaderboardY:r('#leaderboardSection').top,ctaHeight:a.height,ctaTextHeight:text.height,ctaContained:text.left>=a.left&&text.right<=a.right,shortcuts:document.querySelectorAll('.buyer-shortcuts a').length};
   });
   assert(measures.overflow<=1,JSON.stringify(measures)); assert(measures.topupY<measures.leaderboardY); assert(measures.ctaContained); assert(measures.ctaTextHeight<30); assert.equal(measures.shortcuts,3);
   await page.screenshot({path:path.join(out,`nexshop-${process.env.LOCAL==='1'?'local':'live'}-${width}.png`)});
   await page.click('.buyer-hero-actions a');
   await page.waitForSelector('#topupGameGrid .topup-game-card',{timeout:30000});
   await page.type('#topupSearchInput','Mobile Legends');
   await page.waitForFunction(()=>document.querySelector('#topupSearchClearBtn')?.getBoundingClientRect().width>0);
   await new Promise(r=>setTimeout(r,1500)); assert(queries.some(q=>q==='Mobile Legends'),'Search must reach server');
   await page.$eval('#topupSearchClearBtn',e=>e.scrollIntoView({block:'center',behavior:'instant'}));
   await new Promise(r=>setTimeout(r,800));
   console.log('clear hit',await page.$eval('#topupSearchClearBtn',e=>{const r=e.getBoundingClientRect();return {rect:r.toJSON(),hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.outerHTML.slice(0,250)}}));
   await page.click('#topupSearchClearBtn');
   assert.equal(await page.$eval('#topupSearchInput',e=>e.value),'');
   await new Promise(r=>setTimeout(r,1000));
   await page.screenshot({path:path.join(out,`nexshop-${process.env.LOCAL==='1'?'local':'live'}-catalog-${width}.png`)});
   await page.$eval('#topupGameGrid .topup-game-card',e=>e.scrollIntoView({block:'center',behavior:'instant'}));
   await new Promise(r=>setTimeout(r,800));
   await page.click('#topupGameGrid .topup-game-card');
   await page.waitForFunction(()=>document.querySelector('#topupDetail')?.getBoundingClientRect().height>0);
   await page.waitForSelector('#twProductGrid > *',{timeout:30000});
   assert.equal(await page.$eval('#twNextBtn',e=>e.textContent),'Pilih Pembayaran');
   assert.equal(await page.$eval('.buyer-shortcuts',e=>getComputedStyle(e).display),'none');
   await page.waitForFunction(()=>{const e=document.getElementById('appLoader');return !e || getComputedStyle(e).visibility==='hidden' || getComputedStyle(e).display==='none' || getComputedStyle(e).opacity==='0'});
   await new Promise(r=>setTimeout(r,1200));
   await page.click('#twNextBtn');
   assert.equal(await page.$eval('#twNextBtn',e=>e.textContent),'Pilih Pembayaran','Incomplete account cannot advance');
   await page.$eval('#twStep1Error',e=>e.scrollIntoView({block:'center',behavior:'instant'}));
   await new Promise(r=>setTimeout(r,800));
   await page.screenshot({path:path.join(out,`nexshop-${process.env.LOCAL==='1'?'local':'live'}-buy-${width}.png`)});
   assert.deepEqual(errors,[],'No runtime errors'); console.log('PASS',width,JSON.stringify(measures),'server search + clear; real game detail + validation; zero page errors');
   await page.close();
  }
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
