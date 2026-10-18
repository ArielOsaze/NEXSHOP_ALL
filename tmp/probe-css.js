const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
p.on("requestfailed",r=>console.log("FAILED:",r.url()));
p.on("response",r=>{if(r.url().includes("portal-auth"))console.log("RESP",r.status(),r.url());});
await p.setViewport({width:1440,height:900});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});
console.log(await p.evaluate(()=>({sheets:[...document.styleSheets].map(s=>s.href).filter(Boolean).filter(h=>h.includes("portal")),hasRule:[...document.styleSheets].some(s=>{try{return [...s.cssRules].some(r=>r.cssText&&r.cssText.includes("grid-column: 1"))}catch(e){return false}})})));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
