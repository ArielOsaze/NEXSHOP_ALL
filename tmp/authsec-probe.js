const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:390,height:900});
await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});
await new Promise(r=>setTimeout(r,2000));
console.log(JSON.stringify(await p.evaluate(async()=>{
 let cfg=null;try{const r=await fetch("/api/auth/public-config",{credentials:"same-origin"});cfg={s:r.status,b:await r.json()};}catch(e){cfg={err:String(e)}}
 return{sec:typeof window.NexShopAuthSecurity,turnstile:typeof window.turnstile,scripts:[...document.scripts].map(s=>s.src).filter(Boolean).map(s=>s.split("/").pop()),cfg};}),null,2));
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
