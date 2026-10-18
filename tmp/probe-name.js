const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
p.on("pageerror",e=>console.log("ERR:",e.message));
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel Budi",member_code:"M26001BQCNW46PT"}));});
await p.setViewport({width:1440,height:900});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,4000));
console.log(JSON.stringify(await p.evaluate(()=>({src:(document.getElementById("topWidgetFullName")||{}).textContent,code:(document.getElementById("topWidgetMemberCode")||{}).textContent,tvd:(document.getElementById("tvdName")||{}).textContent,tvdCode:(document.getElementById("tvdCode")||{}).textContent,static:!!document.querySelector('#view-dashboard[data-static="1"]'),hasFn:typeof window.__tvdIsiStatis})),null,2));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
