"use strict";
const path=require("path");
const puppeteer=require(path.join(__dirname,"..","node_modules","puppeteer-core"));
const {startPortalFixture}=require("./portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true,args:["--no-sandbox"]});const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel"}));});
await p.setViewport({width:1440,height:1000});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});
await await new Promise(r=>setTimeout(r,1200));
const out=await p.evaluate(()=>{const el=document.querySelector(".nexshop-cookie-banner");if(!el)return{banner:false};const cs=getComputedStyle(el);const hits=[];
for(const sh of document.styleSheets){let rules;try{rules=sh.cssRules}catch(e){continue}for(const r of rules){if(!r.selectorText||!r.style)continue;let m=false;try{m=el.matches(r.selectorText)}catch(e){continue}
if(m&&(r.style.background||r.style.backgroundColor))hits.push({href:(sh.href||"").split("/").pop(),sel:r.selectorText.slice(0,90),bg:r.style.background||r.style.backgroundColor,imp:r.style.getPropertyPriority("background")});}}
return{banner:true,bg:cs.backgroundColor,color:cs.color,hits:hits.slice(-6)};});
console.log(JSON.stringify(out,null,2));await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
