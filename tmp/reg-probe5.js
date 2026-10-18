const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:1440,height:1000});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await p.waitForSelector("#sectionAuth",{visible:true});
await p.evaluate(()=>document.getElementById("tabBtnRegister")?.click());await new Promise(r=>setTimeout(r,500));
console.log(JSON.stringify(await p.evaluate(()=>{const el=document.querySelector("#regStep1 .pw-lihat__teks");const hits=[];
const test=(r)=>{let m=false;try{m=el.matches(r.selectorText)}catch(e){return};if(m&&(r.style.webkitTextFillColor||r.style.color))hits.push({f:(r.parentStyleSheet?.href||"").split("/").pop(),sel:r.selectorText.slice(0,120),fill:r.style.webkitTextFillColor,c:r.style.color,imp:r.style.getPropertyPriority("-webkit-text-fill-color")||r.style.getPropertyPriority("color")});};
for(const sh of document.styleSheets){let rs;try{rs=sh.cssRules}catch(e){continue}for(const r of rs){if(r.selectorText)test(r);else if(r.cssRules)for(const rr of r.cssRules){if(rr.selectorText)test(rr);}}}
return hits;}),null,2));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
