const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:1440,height:1000});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await p.waitForSelector("#sectionAuth",{visible:true});
await p.evaluate(()=>document.getElementById("tabBtnRegister")?.click());await new Promise(r=>setTimeout(r,500));
console.log(JSON.stringify(await p.evaluate(()=>{const bt=document.querySelector(".pw-lihat");const fs=document.querySelector(".reg-group");const lg=document.querySelector(".reg-group-title");
const pick=(el)=>{const s=getComputedStyle(el);return{color:s.color,bg:s.backgroundColor,border:s.borderTopColor,bt:s.borderTopWidth,dt:s.display,ff:s.fontFamily};};
const rules=[];for(const sh of document.styleSheets){let rs;try{rs=sh.cssRules}catch(e){continue}for(const r of rs){if(!r.selectorText||!r.style)continue;let m=false;try{m=bt.matches(r.selectorText)}catch(e){continue}if(m&&(r.style.color||r.style.backgroundColor))rules.push({f:(sh.href||"").split("/").pop(),sel:r.selectorText.slice(0,80),c:r.style.color,b:r.style.backgroundColor});}}
return{btn:pick(bt),fieldset:pick(fs),legend:pick(lg),rules:rules.slice(0,6)};}),null,2));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
