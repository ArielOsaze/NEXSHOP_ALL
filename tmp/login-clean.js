const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:390,height:900});
await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});
await new Promise(r=>setTimeout(r,9000));
console.log(JSON.stringify(await p.evaluate(()=>{const c=document.getElementById("resellerLoginTurnstile");const s=document.getElementById("resellerLoginTurnstileStatus");return{hidden:c.hidden,disp:getComputedStyle(c).display,iframes:c.querySelectorAll("iframe").length,status:s.textContent.trim(),stDisp:getComputedStyle(s).display,hasCfWidget:c.querySelector(".cf-turnstile")!=null};}),null,2));
await p.evaluate(()=>document.querySelector('[data-cookie-choice="all"]')?.click());await new Promise(r=>setTimeout(r,300));
await p.screenshot({path:"C:/Users/ariel/Documents/NexShop 1.2/tmp/login-clean-390.png"});await b.close();})().catch(e=>{console.error(e);process.exit(1)});
