const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:390,height:900});
await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});
await new Promise(r=>setTimeout(r,6000));
console.log(JSON.stringify(await p.evaluate(()=>{const ids=["resellerLoginTurnstile","resellerRegisterTurnstile","resellerLoginTurnstileStatus","resellerRegisterTurnstileStatus"];const o={};for(const id of ids){const e=document.getElementById(id);if(!e){o[id]=null;continue;}const c=getComputedStyle(e);const r=e.getBoundingClientRect();o[id]={tag:e.tagName,hidden:e.hidden,disp:c.display,vis:c.visibility,w:Math.round(r.width),h:Math.round(r.height),iframes:e.querySelectorAll("iframe").length,inner:e.innerHTML.slice(0,80),text:(e.textContent||"").trim().slice(0,90)};}return o;}),null,2));
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
