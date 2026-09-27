"use strict";
const fs=require('fs'),path=require('path'),assert=require('assert'),crypto=require('crypto');
const puppeteer=require('../nexshop-backend/node_modules/puppeteer-core');
const out=path.join(__dirname,'admin-redesign-artifacts');
const phase=process.argv[2]||'after';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-sandbox']});
 const report={phase,checks:[],errors:[],violations:[],blockedWrites:[]};
 try {
  const p=await browser.newPage();
  await p.setCacheEnabled(false);
  p.on('pageerror',e=>report.errors.push(e.message));
  await p.setRequestInterception(true);
  p.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method())){report.blockedWrites.push(r.method()+' '+(new URL(r.url()).pathname.startsWith('/cdn-cgi/')?'/cdn-cgi/[challenge]':new URL(r.url()).pathname));return r.abort();}return r.continue();});
  await p.evaluateOnNewDocument(()=>{localStorage.setItem('nexshop_cookie_consent','v1.all');window.__csp=[];document.addEventListener('securitypolicyviolation',e=>window.__csp.push({directive:e.violatedDirective,uri:e.blockedURI}));});
  for(const width of [390,1440]){
   await p.setViewport({width,height:width===390?844:1000});
   const res=await p.goto('https://nexshop.cloud/topup/mobile-legends',{waitUntil:'networkidle2',timeout:60000});
   await p.waitForSelector('#topupDetail:not(.hidden) .tw-product-card',{timeout:30000});
   await new Promise(r=>setTimeout(r,2500));
   const state=await p.evaluate(()=>({stepCount:document.querySelectorAll('.tw-step-dot').length,products:document.querySelectorAll('.tw-product-card').length,overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),heading:document.getElementById('twGameName').textContent,clamp:getComputedStyle(document.querySelector('.tw-product-card h5')).webkitLineClamp,logo:document.getElementById('twLogo').naturalWidth,errors:window.__csp}));
   report.violations.push(...state.errors);report.checks.push({width,status:res.status(),...state});
   await p.screenshot({path:path.join(out,`live-${phase}-topup-${width}.png`),fullPage:true});
   assert.equal(res.status(),200);assert(state.products>0);assert.equal(state.overflow,0);
   if(phase==='after'){assert.equal(state.stepCount,4);assert.equal(state.clamp,'none');}
  }
  const admin=await p.goto('https://nexshop.cloud/admin/dashboard',{waitUntil:'networkidle2',timeout:60000});
  report.adminGuest={status:admin.status(),url:p.url(),loginRedirect:/\/admin\/login/.test(p.url())};
  assert(report.adminGuest.loginRedirect);
  await p.screenshot({path:path.join(out,`live-${phase}-admin-login.png`),fullPage:true});
  report.violations.push(...await p.evaluate(()=>window.__csp||[]));
  for(const endpoint of ['/api/settings/me','/api/admin/approvals']){
   const r=await fetch('https://nexshop.cloud'+endpoint);report.checks.push({endpoint,status:r.status});assert.equal(r.status,401);
  }
  if(phase==='after'){
   const assets=['script.js','buyer-experience.css','admin/js/dashboard.js','admin/css/admin-redesign.css'];
   for(const asset of assets){const r=await fetch('https://nexshop.cloud/'+asset+'?v=20260927-verification');const text=await r.text();const local=fs.readFileSync(path.join(__dirname,'../nexshop-frontend',asset),'utf8').replace(/\r\n/g,'\n');const hash=s=>crypto.createHash('sha256').update(s.replace(/\r\n/g,'\n')).digest('hex');report.checks.push({asset,status:r.status,match:hash(local)===hash(text)});assert.equal(hash(local),hash(text));}
  }
  assert.equal(report.errors.length,0);assert.equal(report.violations.length,0);
 }finally{fs.writeFileSync(path.join(out,`live-${phase}.json`),JSON.stringify(report,null,2));await browser.close();}
 console.log(JSON.stringify(report,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
