const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:390,height:844});await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});await p.waitForSelector("#sectionAuth",{visible:true});
await p.evaluate(()=>document.getElementById("tabBtnRegister")?.click());await new Promise(r=>setTimeout(r,800));
await p.evaluate(()=>document.querySelector('[data-cookie-choice="all"]')?.click());await new Promise(r=>setTimeout(r,500));
await p.evaluate(()=>window.scrollTo(0,1400));await new Promise(r=>setTimeout(r,600));
const st=await p.evaluate(()=>{const btn=document.getElementById("btnLanjutStep2");const r=btn.getBoundingClientRect();const el=document.elementFromPoint(Math.min(innerWidth-5,Math.max(5,r.x+r.width/2)),Math.min(innerHeight-5,Math.max(5,r.y+r.height/2)));return{scrollY,y:Math.round(r.y),h:Math.round(r.height),hit:el?(el===btn||btn.contains(el)):false,hitCls:el?String(el.className||el.tagName).slice(0,40):null,docH:document.documentElement.scrollHeight};});
console.log(JSON.stringify(st));
await p.screenshot({path:"C:/Users/ariel/Documents/NexShop 1.2/tmp/live-cta-390.png"});await b.close();})().catch(e=>{console.error(e);process.exit(1)});
