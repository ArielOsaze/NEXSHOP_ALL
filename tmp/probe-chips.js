const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel Budi",member_code:"M26001BQCNW46PT"}));});
await p.setViewport({width:1440,height:1000});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,1200));
await p.evaluate(()=>document.querySelector('.tv-nav-link[data-view="view-deposit"]')?.click());await new Promise(r=>setTimeout(r,900));
console.log(JSON.stringify(await p.evaluate(()=>{const row=[...document.querySelectorAll('#view-deposit .tv-btn-deposit-action')].filter(b=>/Rp /.test(b.textContent));const wrap=row[0]?.parentElement;return{chips:row.map(b=>Math.round(b.getBoundingClientRect().width)),rowW:wrap?Math.round(wrap.getBoundingClientRect().width):null,rowScroll:wrap?wrap.scrollWidth:null,overflow:document.documentElement.scrollWidth-innerWidth};})));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
