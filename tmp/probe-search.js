const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel"}));});
await p.setViewport({width:1907,height:966});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,800));
console.log(JSON.stringify(await p.evaluate(()=>{const i=document.getElementById("prMenuSearch");const l=i.closest(".pr-menu-search");const si=getComputedStyle(i),sl=getComputedStyle(l);return{input:{pos:si.position,top:si.top,margin:si.margin,align:si.alignSelf,flex:si.flex,height:si.height,display:si.display,transform:si.transform},label:{display:sl.display,align:sl.alignItems,justify:sl.justifyContent,flexWrap:sl.flexWrap,height:sl.height}};}),null,2));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
