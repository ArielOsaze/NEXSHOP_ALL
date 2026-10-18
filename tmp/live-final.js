const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
for(const w of [390,1440]){const p=await b.newPage();await p.setViewport({width:w,height:1000});
await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});await p.waitForSelector("#sectionAuth",{visible:true});
await p.evaluate(()=>document.getElementById("tabBtnRegister")?.click());await new Promise(r=>setTimeout(r,900));
await p.screenshot({path:`C:/Users/ariel/Documents/NexShop 1.2/tmp/final-reg-${w}.png`});
// dismiss cookie if present, then check CTA reachability
const has=await p.evaluate(()=>!!document.querySelector(".nexshop-cookie-banner"));
if(has) await p.evaluate(()=>document.querySelector('[data-cookie-choice="all"]').click());
await new Promise(r=>setTimeout(r,400));
const st=await p.evaluate(()=>{const btn=document.getElementById("btnLanjutStep2");btn.scrollIntoView({block:"center"});const r=btn.getBoundingClientRect();const el=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return{covered:el!==btn&&!btn.contains(el),coverBy:el?String(el.className||el.tagName).slice(0,30):null,btnY:Math.round(r.y),vh:innerHeight,barH:document.querySelector(".pw-strength-bar")?.getBoundingClientRect().height};});
await p.screenshot({path:`C:/Users/ariel/Documents/NexShop 1.2/tmp/final-cta-${w}.png`});
console.log(w,JSON.stringify(st));await p.close();}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
