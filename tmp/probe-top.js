const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel"}));});
await p.setViewport({width:390,height:844});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,800));
console.log(JSON.stringify(await p.evaluate(()=>{const g=s=>{const e=document.querySelector(s);const r=e.getBoundingClientRect();return[Math.round(r.x),Math.round(r.right),Math.round(r.width)]};return{bar:g(".tv-portal-topbar"),search:g(".tvd-search"),dep:g(".tvd-btn-deposit"),ham:g(".tv-mobile-menu-button"),ov:document.documentElement.scrollWidth-innerWidth};}),null,2));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
