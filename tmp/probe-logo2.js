const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:390,height:844});await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,4000));
const info=await p.evaluate(()=>{const img=document.getElementById("axLoginLogo");const chain=[];let e=img;while(e&&e.tagName!=="HTML"){const c=getComputedStyle(e);chain.push([e.tagName+"."+(e.className||"").toString().slice(0,28),c.display,c.opacity,c.visibility,c.overflow,c.position,c.zIndex,c.filter]);e=e.parentElement;}return{chain};});
console.log(JSON.stringify(info,null,1));
const el=await p.$("#axLoginLogo");if(el){await el.screenshot({path:"C:/Users/ariel/Documents/NexShop 1.2/tmp/logo-el.png"});console.log("el shot ok");}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
