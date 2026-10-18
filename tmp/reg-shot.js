const path=require("path");
const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
for(const w of [390,1440]){const p=await b.newPage();await p.setViewport({width:w,height:900,deviceScaleFactor:1});
await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});
await p.waitForSelector("#sectionAuth",{visible:true});
await p.evaluate(()=>document.getElementById("tabBtnRegister")?.click());
await new Promise(r=>setTimeout(r,700));
const st=await p.evaluate(()=>{const step=document.querySelector(".tv-reg-steps, .reg-steps, [class*=step]");const ov=document.documentElement.scrollWidth-innerWidth;
const offenders=[...document.querySelectorAll("#sectionAuth *")].filter(el=>{const r=el.getBoundingClientRect();return r.right>innerWidth+1&&getComputedStyle(el).display!=="none";}).slice(0,8).map(el=>({tag:el.tagName,cls:String(el.className).slice(0,60),right:Math.round(el.getBoundingClientRect().right)}));
return{overflow:ov,step:step?step.className:null,offenders};});
console.log(w,JSON.stringify(st));
await p.screenshot({path:`C:/Users/ariel/Documents/NexShop 1.2/tmp/reg-${w}.png`,fullPage:false});await p.close();}
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
