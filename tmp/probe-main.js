const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel Budi",member_code:"M26001BQCNW46PT"}));});
await p.setViewport({width:390,height:844});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,800));
console.log(JSON.stringify(await p.evaluate(()=>{const e=document.querySelector(".tv-console-main");const c=getComputedStyle(e);const par=e.parentElement;const pc=getComputedStyle(par);return{width:c.width,maxW:c.maxWidth,minW:c.minWidth,flex:c.flex,margin:c.margin,gridCol:c.gridColumn,padding:c.padding,parent:{tag:par.tagName,cls:par.className,width:pc.width,cols:pc.gridTemplateColumns,display:pc.display}};}),null,2));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
