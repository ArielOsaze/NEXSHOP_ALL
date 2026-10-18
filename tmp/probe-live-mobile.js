const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
for(const w of [390,624]){
  const p=await b.newPage();await p.setViewport({width:w,height:900});
  await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,3000));
  await p.evaluate(()=>document.querySelector('[data-cookie-choice="all"]')?.click());
  const st=await p.evaluate(()=>{const st2=s=>{const e=document.querySelector(s);if(!e)return null;const c=getComputedStyle(e);const r=e.getBoundingClientRect();return{d:c.display,w:Math.round(r.width),h:Math.round(r.height),y:Math.round(r.y)}};return{intro:st2(".tv-auth-intro"),card:st2(".tv-auth-card"),head:st2(".tv-auth-card-head"),brand:st2(".ax-mobile-brand"),auth:st2("#sectionAuth"),body:getComputedStyle(document.body).paddingBottom,ov:document.documentElement.scrollWidth-innerWidth};});
  console.log(w,JSON.stringify(st));
  await p.screenshot({path:`C:/Users/ariel/Documents/NexShop 1.2/tmp/live-m-${w}.png`,fullPage:false});
  await p.close();
}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
