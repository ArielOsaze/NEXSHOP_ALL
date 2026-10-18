const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel Budi"}));});
await p.setViewport({width:1440,height:1000});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,1600));
console.log(JSON.stringify(await p.evaluate(()=>[...document.querySelectorAll("button,a")].map(e=>{const r=e.getBoundingClientRect();return [e.tagName+"."+(e.className||"").toString().slice(0,30), Math.round(r.width)+"x"+Math.round(r.height), (e.textContent||"").trim().slice(0,14), (e.getAttribute("aria-label")||"").slice(0,20), Math.round(r.top)];}).filter(x=>{const [w,h]=x[1].split("x").map(Number);return w<34||h<34;}))));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
