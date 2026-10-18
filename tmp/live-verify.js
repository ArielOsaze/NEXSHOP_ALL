const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
for(const w of [390,1440]){const p=await b.newPage();await p.setViewport({width:w,height:900});
await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});await p.waitForSelector("#sectionAuth",{visible:true});
await p.evaluate(()=>document.getElementById("tabBtnRegister")?.click());await new Promise(r=>setTimeout(r,900));
await p.evaluate(()=>document.querySelector('[data-cookie-choice="all"]')?.click());await new Promise(r=>setTimeout(r,400));
await p.screenshot({path:`C:/Users/ariel/Documents/NexShop 1.2/tmp/live-top-${w}.png`});
await p.evaluate(()=>document.querySelectorAll(".channel-card")[0].click());await new Promise(r=>setTimeout(r,300));
const ch=await p.evaluate(()=>{const e=document.getElementById("channelError");return{hidden:e.hidden,display:getComputedStyle(e).display};});
await p.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));await new Promise(r=>setTimeout(r,500));
await p.screenshot({path:`C:/Users/ariel/Documents/NexShop 1.2/tmp/live-bottom-${w}.png`});
const st=await p.evaluate(()=>({ov:document.documentElement.scrollWidth-innerWidth,theme:document.documentElement.getAttribute("data-theme"),app:getComputedStyle(document.getElementById("regMonthly")).appearance,bar:document.querySelector(".pw-strength-bar").getBoundingClientRect().height}));
console.log(w,JSON.stringify({...ch,...st}));await p.close();}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
