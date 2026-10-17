"use strict";
const path=require("path");
const puppeteer=require(path.join(__dirname,"..","node_modules","puppeteer-core"));
const {startPortalFixture}=require("./portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true,args:["--no-sandbox"]});const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel"}));});
await p.setViewport({width:1440,height:1000});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});
await p.waitForFunction(()=>{const d=document.getElementById("sectionDashboard");return d&&!d.hidden;},{timeout:20000});
const out=await p.evaluate(()=>{const el=document.querySelector(".tv-sidebar");const hits=[];let i=0;
for(const sh of document.styleSheets){let rules;try{rules=sh.cssRules}catch(e){continue}
 for(const r of rules){i++; if(!r.selectorText||!r.style)continue; let m=false;try{m=el.matches(r.selectorText)}catch(e){continue}
  if(m&&(r.style.background||r.style.backgroundColor))hits.push({i,href:(sh.href||"").split("/").pop(),sel:r.selectorText.slice(0,120),bg:r.style.background||r.style.backgroundColor,imp:r.style.getPropertyPriority("background")||r.style.getPropertyPriority("background-color")});}}
return {hits:hits.slice(-8),sheetCount:document.styleSheets.length};});
console.log(JSON.stringify(out,null,2));await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
