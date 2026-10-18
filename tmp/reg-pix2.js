const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:1440,height:1000,deviceScaleFactor:1});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await p.waitForSelector("#sectionAuth",{visible:true});
await p.evaluate(()=>document.getElementById("tabBtnRegister")?.click());await new Promise(r=>setTimeout(r,600));
const r=await p.evaluate(()=>{const b=document.querySelector("#regStep1 .pw-lihat");const t=b.querySelector(".pw-lihat__teks");const S=e=>{const s=getComputedStyle(e);const x=e.getBoundingClientRect();return{x:Math.round(x.x),y:Math.round(x.y),w:Math.round(x.width),h:Math.round(x.height),c:s.color,fill:s.webkitTextFillColor,bg:s.backgroundColor,bc:s.borderColor,bw:s.borderWidth};};return{btn:S(b),txt:S(t)}});
console.log(JSON.stringify(r));
await p.screenshot({path:"C:/Users/ariel/Documents/NexShop 1.2/tmp/reg--full.png"});
await b.close();await new Promise(r2=>f.server.close(r2));})().catch(e=>{console.error(e);process.exit(1)});
