const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
for(const w of [1280,1180,1100,1024,992,960]){
 const p=await b.newPage();
 await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel Budi"}));});
 await p.setViewport({width:w,height:900});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,1200));
 const d=await p.evaluate(()=>{const sb=document.querySelector(".tv-sidebar");const lbl=document.querySelector(".pr-navlabel");const sr=sb.getBoundingClientRect();const lr=lbl.getBoundingClientRect();const c=getComputedStyle(sb);return{sbW:Math.round(sr.width),lblX:Math.round(lr.left),padKiri:c.paddingLeft,scroll:sb.scrollWidth,client:sb.clientWidth,col:getComputedStyle(document.querySelector(".tv-console-layout")).gridTemplateColumns,disp:c.display};});
 console.log(w,JSON.stringify(d));await p.close();
}
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
