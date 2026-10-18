const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
for(const [url,name] of [["http://localhost:8899/admin/login.html","admin"],["http://localhost:8899/portal-reseller.html","portal"]]){
 for(const w of [1440,390]){
  const p=await b.newPage();await p.setViewport({width:w,height:900,deviceScaleFactor:1});
  await p.goto(url,{waitUntil:"networkidle2",timeout:60000});await new Promise(r=>setTimeout(r,1200));
  const st=await p.evaluate(()=>{const card=document.querySelector(".nx-stack, .tv-auth-card");const r=card?card.getBoundingClientRect():null;return{theme:document.documentElement.getAttribute("data-theme"),ov:document.documentElement.scrollWidth-innerWidth,cardW:r?Math.round(r.width):null,cardX:r?Math.round(r.x):null,hero:!!document.querySelector(".nx-hero, .tv-auth-intro")};});
  console.log(name,w,JSON.stringify(st));
  await p.screenshot({path:`C:/Users/ariel/Documents/NexShop 1.2/tmp/${name}-login-${w}.png`,fullPage:false});await p.close();
 }}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
