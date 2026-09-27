"use strict";
// Safe UI coverage: real scripts/components; fixture-only APIs; no production writes.
const fs=require('fs'),path=require('path'),assert=require('assert');
const puppeteer=require('../nexshop-backend/node_modules/puppeteer-core');
const {startFixtureServer}=require('./admin-redesign-fixture');
const out=path.join(__dirname,'admin-redesign-artifacts');
const chrome='C:/Program Files/Google/Chrome/Application/chrome.exe';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const results=[]; const inventory=[];
 for(const role of ['admin','staff']) {
  const f=await startFixtureServer({role});
  const browser=await puppeteer.launch({executablePath:chrome,headless:true,args:['--no-sandbox']});
  try {
   const p=await browser.newPage();const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   await p.setRequestInterception(true);
   p.on('request',r=>{const u=new URL(r.url()); if(u.pathname.startsWith('/api/')&&u.hostname!=='127.0.0.1')return r.abort(); if(!['GET','HEAD'].includes(r.method())&&u.hostname!=='127.0.0.1')return r.abort();return r.continue();});
   await p.evaluateOnNewDocument(()=>{sessionStorage.setItem('nexshop-admin-token','fixture-only');sessionStorage.setItem('nexshop_admin_pin_trusted','1');window.confirm=()=>false;window.prompt=()=>null;});
   await p.setViewport({width:1440,height:1000});
   await p.goto(f.base+'/admin/dashboard.html',{waitUntil:'networkidle2'});
   await p.waitForFunction(()=>document.getElementById('adminGateOverlay').classList.contains('is-open'));
   const views=await p.$$eval('#sidebarNav [data-view]',ns=>ns.map(n=>({id:n.dataset.view,label:n.textContent.trim()})));
   assert.equal(views.length,19);
   if(role==='admin')inventory.push(...await p.$$eval('.view-section',ns=>ns.map(n=>({id:n.id,controls:[...n.querySelectorAll('button,input,select,textarea,a')].map(c=>({tag:c.tagName,id:c.id,label:(c.textContent||c.getAttribute('aria-label')||c.getAttribute('placeholder')||'').trim().slice(0,140),handler:c.getAttribute('data-csp-onclick')||null})),forms:n.querySelectorAll('form').length,tables:n.querySelectorAll('table').length}))));
   await p.screenshot({path:path.join(out,`workspace-${role}-desktop.png`),fullPage:true});
   for(const v of views){
    const blocked=role==='staff'&&['users','waApi','aimgmt','musicplayer'].includes(v.id);
    const startErrors=errors.length,startUnknown=f.unknown.length;
    await p.evaluate(()=>document.querySelectorAll('.modal.show').forEach(n=>bootstrap.Modal.getInstance(n)?.hide()));
    await new Promise(r=>setTimeout(r,350));
    const previous=await p.evaluate(()=>currentView);
    await p.evaluate(id=>document.querySelector(`#sidebarNav [data-view="${id}"]`).click(),v.id);
    await new Promise(r=>setTimeout(r,500));
    const state=await p.evaluate(()=>({active:document.querySelector('.view-section:not(.d-none)')?.id,current:currentView,context:document.getElementById('topbarContextLabel').textContent,overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),text:document.querySelector('.view-section:not(.d-none)')?.innerText.slice(0,250)}));
    const ok=blocked?state.current===previous:state.active==='view-'+v.id&&state.current===v.id&&state.overflow===0;
    results.push({role,view:v.id,check:blocked?'role denial':'navigation desktop',status:ok?'pass':'fail',state,errors:errors.slice(startErrors),unknown:f.unknown.slice(startUnknown)});
    if(!blocked){
     await p.setViewport({width:390,height:844});
     await new Promise(r=>setTimeout(r,400));
     const overflow=await p.evaluate(()=>Math.max(0,document.documentElement.scrollWidth-innerWidth));
     if(overflow>1) console.log('overflow',v.id,await p.$$eval('.view-section:not(.d-none) *',ns=>ns.filter(n=>n.getBoundingClientRect().right>innerWidth+2).slice(0,12).map(n=>({tag:n.tagName,cls:n.className,id:n.id,width:n.getBoundingClientRect().width}))));
     results.push({role,view:v.id,check:'mobile layout',status:overflow<=1?'pass':'fail',overflow});
     if(['topup','orders','settings','approvals'].includes(v.id))await p.screenshot({path:path.join(out,`workspace-${role}-${v.id}-mobile.png`),fullPage:true});
     await p.setViewport({width:1440,height:1000});
    }
   }
   // A secure Users action legitimately opens the PIN modal; cancel it before unrelated UI checks.
   await p.evaluate(()=>document.querySelectorAll('.modal.show').forEach(n=>bootstrap.Modal.getInstance(n)?.hide()));
   await new Promise(r=>setTimeout(r,500));
   await p.type('#adminNavSearch','produk');
   const search=await p.evaluate(()=>({visible:[...document.querySelectorAll('#sidebarNav .nav-link')].filter(n=>n.getBoundingClientRect().height>0).map(n=>n.dataset.view),status:document.getElementById('adminNavSearchStatus').textContent}));
   results.push({role,check:'navigation search',status:search.visible.includes('products')&&search.visible.includes('topup')&&search.visible.length===2?'pass':'fail',search});
   await p.$eval('#adminNavSearch',n=>{n.value='';n.dispatchEvent(new Event('input'));});
   await p.evaluate(()=>document.querySelector('#sidebarNav [data-view="dashboard"]').click());
   await p.click('[data-admin-task="orders"]');
   results.push({role,check:'overview task link',status:await p.evaluate(()=>currentView==='orders')?'pass':'fail'});
   // Open/cancel form without saving, using real Bootstrap.
   await p.evaluate(()=>document.querySelector('#sidebarNav [data-view="products"]').click());
   await p.evaluate(()=>openProductModal());
   await p.waitForSelector('#productModal.show');
   results.push({role,check:'product form open',status:'pass'});
   await p.evaluate(()=>bootstrap.Modal.getInstance(document.getElementById('productModal')).hide());
   await new Promise(r=>setTimeout(r,400));
   // Fail closed on a failed product read; no fixture credentials leave localhost.
   await p.setRequestInterception(false);
   await p.setRequestInterception(true);
   p.removeAllListeners('request');
   p.on('request',r=>new URL(r.url()).pathname==='/api/products'?r.respond({status:503,contentType:'application/json',body:JSON.stringify({message:'Fixture service unavailable'})}):r.continue());
   await p.evaluate(()=>loadProducts());
   const failure=await p.$eval('#products',n=>n.innerText);
   results.push({role,check:'product read error state',status:/Gagal mengambil data/.test(failure)?'pass':'fail',text:failure});
   results.push({role,check:'no financial/order/message mutation',status:f.requests.every(r=>r.method==='GET')?'pass':'fail',mutations:f.requests.filter(r=>r.method!=='GET')});
   results.push({role,check:'fixture routes implemented',status:f.unknown.length?'fail':'pass',unknown:f.unknown});
   results.push({role,check:'runtime exceptions',status:errors.length?'fail':'pass',errors});
   fs.writeFileSync(path.join(out,`matrix-${role}-requests.json`),JSON.stringify({requests:f.requests,unknown:f.unknown,errors},null,2));
  }finally{await browser.close();await new Promise(r=>f.server.close(r));}
 }
 const counts=results.reduce((a,r)=>(a[r.status]=(a[r.status]||0)+1,a),{});
 const report={scope:'Fixture UI only; no live authenticated actions; chart/external API correctness not asserted',counts,views:inventory.length,results,inventory};
 fs.writeFileSync(path.join(out,'feature-matrix.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify({counts,views:inventory.length,failures:results.filter(x=>x.status==='fail')},null,2));
 process.exitCode=counts.fail?1:0;
})().catch(e=>{console.error(e);process.exitCode=1;});
