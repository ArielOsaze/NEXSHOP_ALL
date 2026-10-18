const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
for(const w of [1024,992,960,1180]){
 const p=await b.newPage();
 await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel Budi"}));});
 await p.setViewport({width:w,height:900});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,1300));
 console.log(w,JSON.stringify(await p.evaluate(()=>{const sb=document.querySelector(".tv-sidebar");const main=document.querySelector(".tv-console-main");const c=getComputedStyle(sb);return{sbX:Math.round(sb.getBoundingClientRect().left),tf:c.transform,mainW:Math.round(main.getBoundingClientRect().width),ov:document.documentElement.scrollWidth-innerWidth};})));await p.close();
}
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
