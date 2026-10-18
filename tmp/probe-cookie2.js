const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel"}));});
await p.setViewport({width:390,height:844});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,900));
console.log(JSON.stringify(await p.evaluate(()=>{const b=document.querySelector(".nexshop-cookie-button--primary");const cs=b?getComputedStyle(b):null;const v=document.querySelector(".tv-console-view");return{btn:cs?{bg:cs.backgroundColor,c:cs.color,fill:cs.webkitTextFillColor}:null,padBottom:v?getComputedStyle(v).paddingBottom:null,ov:document.documentElement.scrollWidth-innerWidth};}),null,2));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
