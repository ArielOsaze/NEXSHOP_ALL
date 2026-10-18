const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel Budi",member_code:"M26001BQCNW46PT"}));});
await p.setViewport({width:390,height:844});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,1800));
await p.evaluate(()=>document.querySelector('[data-cookie-choice="all"]')?.click());await new Promise(r=>setTimeout(r,500));
await p.screenshot({path:"C:/Users/ariel/Documents/NexShop 1.2/tmp/dash-390.png",fullPage:true});
console.log(JSON.stringify(await p.evaluate(()=>({ov:document.documentElement.scrollWidth-innerWidth,stats:getComputedStyle(document.querySelector(".tvd-grid4")).gridTemplateColumns}))));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
