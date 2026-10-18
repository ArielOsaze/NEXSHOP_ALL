const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:390,height:844});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});
console.log(JSON.stringify(await p.evaluate(()=>{const out=[];for(const s of document.styleSheets){const h=s.href||"(inline)";if(!h.includes("portal-list")&&!h.includes("portal-exact"))continue;let n=0,txt="";try{n=s.cssRules.length;txt=[...s.cssRules].map(r=>r.cssText).join(" ").slice(0,200)}catch(e){txt="ERR"}out.push([h.split("/").pop(),n,txt.includes("tv-console-main"),txt.includes("tvd-page-head")]);}return out;}),null,2));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
