const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel"}));});
await p.setViewport({width:1440,height:1000});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,700));
await p.evaluate(()=>document.querySelector('.tv-nav-link[data-view="view-transactions"]')?.click());await new Promise(r=>setTimeout(r,600));
console.log(JSON.stringify(await p.evaluate(()=>{const el=document.querySelector('#view-transactions .tv-data-table thead th');if(!el)return null;const hits=[];
function walk(rs,sh){for(const r of rs){if(r.selectorText){let m=false;try{m=el.matches(r.selectorText)}catch(e){m=false}if(m&&r.style.backgroundColor)hits.push({f:(sh.href||"").split("/").pop().split("?")[0],sel:r.selectorText.slice(0,100),bg:r.style.backgroundColor,imp:r.style.getPropertyPriority("background-color")});}else if(r.cssRules){walk(r.cssRules,sh);}}}
for(const sh of document.styleSheets){let rs;try{rs=sh.cssRules}catch(e){continue}walk(rs,sh);}return{bg:getComputedStyle(el).backgroundColor,hits:hits.slice(-5)};}),null,2));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
