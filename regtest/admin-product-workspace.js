"use strict";
// Read-only fixture check: products must be reachable before maintenance actions.
const assert=require('assert');
const puppeteer=require('../nexshop-backend/node_modules/puppeteer-core');
const {startFixtureServer}=require('./admin-redesign-fixture');
const path=require('path');
(async()=>{
 const f=await startFixtureServer({role:'admin'});
 const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-sandbox']});
 try {
  const page=await browser.newPage();
  await page.evaluateOnNewDocument(()=>{sessionStorage.setItem('nexshop-admin-token','fixture-only');sessionStorage.setItem('nexshop_admin_pin_trusted','1')});
  for(const width of [1440,390]){
   await page.setViewport({width,height:900});
   await page.goto(f.base+'/admin/dashboard.html',{waitUntil:'networkidle2'});
   await page.waitForFunction(()=>document.querySelector('#adminGateOverlay')?.classList.contains('is-open'));
   await page.evaluate(()=>document.querySelector('[data-view="topup"]').click());
   await page.waitForFunction(()=>!document.querySelector('#view-topup').classList.contains('d-none'));
   const result=await page.evaluate(()=>{
    const pos=s=>{let r=document.querySelector(s).getBoundingClientRect();return {top:r.top,bottom:r.bottom,width:r.width}};
    return {filter:pos('#catalogCategorySelect'),table:pos('#topupProducts'),bulk:pos('#bulkFilterCard'),sync:pos('#btnSyncFull'),smart:pos('#btnSmartActivateAll'),overflow:document.documentElement.scrollWidth-innerWidth,visible:!document.querySelector('#topupTabProducts').classList.contains('d-none')};
   });
   assert(result.visible);assert(result.overflow<=1,`topup overflow ${width}`);
   assert(result.filter.top < result.table.top && result.table.top < result.bulk.top && result.bulk.top < result.sync.top,`workflow order ${width}: ${JSON.stringify(result)}`);
   await page.screenshot({path:path.join(__dirname,'admin-redesign-artifacts',`product-workspace-${width}.png`)});
   await page.evaluate(()=>document.querySelector('[data-view="products"]').click());
   const shop=await page.evaluate(()=>({input:document.querySelector('#search').getBoundingClientRect().width,overflow:document.documentElement.scrollWidth-innerWidth}));
   assert(shop.input>140 && shop.overflow<=1,`shop products width ${width}: ${JSON.stringify(shop)}`);
   console.log(`PASS admin-product-workspace ${width}`,JSON.stringify({filterY:result.filter.top,tableY:result.table.top,bulkY:result.bulk.top,syncY:result.sync.top,overflow:result.overflow}));
  }
  assert(f.requests.every(r=>r.method==='GET'),'fixture mutation');
 }finally{await browser.close();await new Promise(r=>f.server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1});
