const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
for(const [url,name] of [["https://nexshop.cloud/portal-reseller","portal"],["https://nexshop.cloud/admin/login","admin"]]){
 for(const w of [1440,390]){
  const p=await b.newPage();await p.setViewport({width:w,height:900});
  await p.goto(url,{waitUntil:"networkidle2",timeout:60000});await new Promise(r=>setTimeout(r,3000));
  await p.evaluate(()=>document.querySelector('[data-cookie-choice="all"]')?.click());await new Promise(r=>setTimeout(r,400));
  await p.screenshot({path:`C:/Users/ariel/Documents/NexShop 1.2/tmp/final-${name}-${w}.png`});
  const ok=await p.evaluate(()=>({ov:document.documentElement.scrollWidth-innerWidth,ts:!!document.querySelector('#resellerLoginTurnstile .cf-turnstile, #adminLoginTurnstile .cf-turnstile, #resellerLoginTurnstile, #adminLoginTurnstile')}));
  console.log(name,w,JSON.stringify(ok));await p.close();
 }}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
