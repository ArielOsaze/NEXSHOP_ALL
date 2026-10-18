const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel"}));});
await p.setViewport({width:1440,height:1000});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,900));
console.log(JSON.stringify(await p.evaluate(()=>{const th=document.querySelector(".tv-data-table thead th");if(!th)return null;const r=th.getBoundingClientRect();let chain=[],n=th;for(let i=0;i<8&&n;i++,n=n.parentElement)chain.push(n.tagName+(n.id?"#"+n.id:"")+"."+String(n.className).slice(0,26));return{bg:getComputedStyle(th).backgroundColor,rect:[Math.round(r.x),Math.round(r.y)],chain,matches:th.matches("html:has(#sectionDashboard) #sectionDashboard table thead th")};}),null,2));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
