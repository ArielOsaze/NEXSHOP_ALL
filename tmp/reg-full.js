const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
for(const w of [390,1440]){const p=await b.newPage();await p.setViewport({width:w,height:900});
await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await p.waitForSelector("#sectionAuth",{visible:true});
await p.evaluate(()=>document.getElementById("tabBtnRegister")?.click());await new Promise(r=>setTimeout(r,500));
await p.screenshot({path:`C:/Users/ariel/Documents/NexShop 1.2/tmp/regfull-${w}.png`,fullPage:true});
await p.evaluate(()=>document.getElementById("btnLanjutStep2")?.click());await new Promise(r=>setTimeout(r,700));
const st=await p.evaluate(()=>({step:document.querySelector(".reg-step.is-active .reg-step-label")?.textContent,panel:document.querySelector("#regStep2")&&!document.querySelector("#regStep2").hidden,ov:document.documentElement.scrollWidth-innerWidth}));
console.log(w,JSON.stringify(st));
await p.screenshot({path:`C:/Users/ariel/Documents/NexShop 1.2/tmp/regstep2-${w}.png`,fullPage:true});await p.close();}
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
