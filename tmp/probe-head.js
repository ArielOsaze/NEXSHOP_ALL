const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:390,height:844});await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,4000));
console.log(JSON.stringify(await p.evaluate(()=>{const st=s=>{const e=document.querySelector(s);if(!e)return null;const c=getComputedStyle(e);const r=e.getBoundingClientRect();return{d:c.display,w:Math.round(r.width),h:Math.round(r.height),vis:c.visibility,op:c.opacity}};return{head:st(".tv-auth-card-head"),logo:st(".tv-auth-card-logo"),title:st(".tv-auth-card-title"),intro:st(".tv-auth-intro"),card:st(".tv-auth-card")};}),null,2));
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
