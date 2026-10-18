const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
for(const w of [320,360,390,768,1024,1440]){const p=await b.newPage();await p.setViewport({width:w,height:900});
await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await p.waitForSelector("#sectionAuth",{visible:true});
await p.evaluate(()=>document.getElementById("tabBtnRegister")?.click());await new Promise(r=>setTimeout(r,400));
const st=await p.evaluate(()=>{const bad=[...document.querySelectorAll("#regStep1 *")].filter(e=>{const r=e.getBoundingClientRect();const s=getComputedStyle(e);return s.display!=="none"&&s.visibility!=="hidden"&&(r.right>innerWidth+1||r.left<-1);}).length;const steps=document.querySelector(".reg-steps").getBoundingClientRect();return{ov:document.documentElement.scrollWidth-innerWidth,bad,stepsH:Math.round(steps.height)};});
console.log(w,JSON.stringify(st));await p.close();}
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
