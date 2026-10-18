const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel Osaze Koinda Budi"}));});
await p.setViewport({width:1440,height:1000});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,1500));
console.log(JSON.stringify(await p.evaluate(()=>{const out=[];for(const e of document.querySelectorAll("*")){const t=(e.textContent||"").trim();if(t.includes("Pengumuman dari admin")&&e.children.length<4){const r=e.getBoundingClientRect();out.push({tag:e.tagName,cls:String(e.className).slice(0,50),rect:[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)],kids:e.children.length,txt:t.slice(0,60),ov:getComputedStyle(e).overflow});}}return out.slice(0,6);}),null,2));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
