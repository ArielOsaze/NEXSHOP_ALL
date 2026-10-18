const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:390,height:844});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await p.waitForSelector("#sectionAuth",{visible:true});
await p.evaluate(()=>document.getElementById("tabBtnRegister")?.click());await new Promise(r=>setTimeout(r,500));
await p.evaluate(()=>document.querySelectorAll(".channel-card")[0].click());await new Promise(r=>setTimeout(r,300));
console.log(JSON.stringify(await p.evaluate(()=>{const e=document.getElementById("channelError");const s=getComputedStyle(e);return{hidden:e.hidden,display:s.display,vis:s.visibility,val:document.getElementById("regChannel").value,aktif:document.querySelectorAll(".channel-card.is-aktif").length};})));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
