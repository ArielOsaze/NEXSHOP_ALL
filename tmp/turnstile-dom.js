const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:390,height:900});
await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});
await new Promise(r=>setTimeout(r,5000));
console.log(JSON.stringify(await p.evaluate(()=>{const ids=["portalCaptchaContainer","loginCaptchaContainer","registerCaptchaContainer"];const all=[...document.querySelectorAll("[id*=aptcha]")].map(e=>{const c=getComputedStyle(e);const r=e.getBoundingClientRect();return{id:e.id,hidden:e.hidden,disp:c.display,vis:c.visibility,w:Math.round(r.width),h:Math.round(r.height),iframes:e.querySelectorAll("iframe").length,html:e.innerHTML.length};});return{all,ws:window.turnstile&&typeof window.turnstile.render};}),null,2));
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
