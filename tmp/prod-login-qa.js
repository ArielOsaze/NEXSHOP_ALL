const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
for(const [url,name] of [["https://nexshop.cloud/portal-reseller","portal"],["https://nexshop.cloud/admin/login","admin"]]){
 for(const w of [1440,390]){
  const p=await b.newPage();await p.setViewport({width:w,height:900});
  await p.goto(url,{waitUntil:"networkidle2",timeout:60000});await new Promise(r=>setTimeout(r,4000));
  const st=await p.evaluate(()=>{const card=document.querySelector(".tv-auth-card, .nx-stack");const r=card?card.getBoundingClientRect():null;
   const ts=document.getElementById("resellerLoginTurnstile")||document.getElementById("adminLoginTurnstile");
   const status=document.getElementById("resellerLoginTurnstileStatus")||document.getElementById("adminLoginTurnstileStatus");
   return{theme:document.documentElement.getAttribute("data-theme"),ov:document.documentElement.scrollWidth-innerWidth,cardW:r?Math.round(r.width):null,cardX:r?Math.round(r.x):null,
    ts:[ts?ts.hidden:null,ts?ts.querySelectorAll("iframe").length:null,ts?Math.round(ts.getBoundingClientRect().width):null],status:status?status.textContent.trim().slice(0,60):null,statusDisp:status?getComputedStyle(status).display:null};});
  console.log(name,w,JSON.stringify(st));
  await p.screenshot({path:`C:/Users/ariel/Documents/NexShop 1.2/tmp/prod-${name}-${w}.png`});await p.close();
 }}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
