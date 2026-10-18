const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel"}));});
await p.setViewport({width:1907,height:966});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,900));
console.log(JSON.stringify(await p.evaluate(()=>{const g=s=>{const e=document.querySelector(s);const r=e.getBoundingClientRect();const c=getComputedStyle(e);return{x:Math.round(r.x),w:Math.round(r.width),right:Math.round(r.right),pad:c.padding,mar:c.margin,box:c.boxSizing,width:c.width};};return{main:g('.tv-console-main'),row:g('.tv-main-grid-row'),widgets:g('.tv-top-widgets-grid'),hello:g('.tvd-hello'),view:g('#view-dashboard')};}),null,2));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
