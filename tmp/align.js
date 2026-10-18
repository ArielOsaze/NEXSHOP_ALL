const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:1440,height:900});await p.goto("http://localhost:8899/portal-reseller.html",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,600));
console.log(JSON.stringify(await p.evaluate(()=>{const sel=[".tv-auth-card-head",".tv-auth-tabs",".tv-auth-separation-note","form","#loginEmail",".tv-auth-primary"];const o={};for(const s of sel){const e=document.querySelector(s);if(!e){o[s]=null;continue}const r=e.getBoundingClientRect();o[s]={x:Math.round(r.x),w:Math.round(r.width),right:Math.round(r.right)}}return o;}),null,2));
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
