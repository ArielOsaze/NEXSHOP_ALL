const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:1440,height:1000});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});
await p.waitForSelector("#sectionAuth",{visible:true});await p.evaluate(()=>document.getElementById("tabBtnRegister")?.click());await new Promise(r=>setTimeout(r,600));
console.log(JSON.stringify(await p.evaluate(()=>{const li=document.querySelector(".reg-step.is-active");const lab=li?.querySelector(".reg-step-label");const num=li?.querySelector(".reg-step-num");const cs=e=>{const s=getComputedStyle(e);return{color:s.color,bg:s.backgroundColor,border:s.borderColor,fs:s.fontSize,pad:s.padding}};return{li:li?cs(li):null,label:lab?cs(lab):null,num:num?cs(num):null,tokens:{ink:getComputedStyle(document.documentElement).getPropertyValue("--nx-ink"),soft:getComputedStyle(document.documentElement).getPropertyValue("--nx-accent-soft")}};}),null,2));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
