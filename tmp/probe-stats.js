const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel"}));});
await p.setViewport({width:1907,height:966});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,900));
console.log(JSON.stringify(await p.evaluate(()=>{const row=document.querySelector(".tv-transaksi-stats-row");const cs=getComputedStyle(row);return{disp:cs.display,cols:cs.gridTemplateColumns,pad:cs.padding,gap:cs.gap,kids:[...row.children].map(e=>{const r=e.getBoundingClientRect();const s=getComputedStyle(e);return[Math.round(r.x),Math.round(r.width),s.padding,s.borderLeftWidth,s.margin];})};}),null,2));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
