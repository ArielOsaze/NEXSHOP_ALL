const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel Budi"}));});
await p.setViewport({width:992,height:900});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,1500));
console.log(JSON.stringify(await p.evaluate(()=>{const rantai=[];let e=document.querySelector(".pr-navlabel");while(e&&e.tagName!=="HTML"){const c=getComputedStyle(e);rantai.push({tag:e.tagName+"."+(e.className||"").toString().slice(0,26),x:Math.round(e.getBoundingClientRect().left),ml:c.marginLeft,pl:c.paddingLeft,tf:c.transform,pos:c.position,left:c.left});e=e.parentElement;}return rantai;}),null,1));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
