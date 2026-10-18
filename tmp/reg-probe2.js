const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:1440,height:1000});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});
await p.waitForSelector("#sectionAuth",{visible:true});await p.evaluate(()=>document.getElementById("tabBtnRegister")?.click());await new Promise(r=>setTimeout(r,600));
console.log(JSON.stringify(await p.evaluate(()=>{const el=document.querySelector(".reg-step.is-active .reg-step-label");const hits=[];
for(const sh of document.styleSheets){let rules;try{rules=sh.cssRules}catch(e){continue}for(const r of rules){if(!r.selectorText||!r.style)continue;let m=false;try{m=el.matches(r.selectorText)}catch(e){continue}if(m&&(r.style.color||r.style.webkitTextFillColor))hits.push({href:(sh.href||"").split("/").pop(),sel:r.selectorText.slice(0,110),color:r.style.color,fill:r.style.webkitTextFillColor,imp:r.style.getPropertyPriority("color")});}}
return hits;}),null,2));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
