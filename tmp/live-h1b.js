const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:1440,height:1000});await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});await new Promise(r=>setTimeout(r,1200));
console.log(JSON.stringify(await p.evaluate(()=>{const h=document.querySelector("#portalAuthHeadline");return [...h.querySelectorAll("*")].map(el=>{const c=getComputedStyle(el);return{tag:el.tagName,text:el.textContent.trim().slice(0,40),color:c.color,fill:c.webkitTextFillColor,bg:c.backgroundImage,fs:c.fontSize,display:c.display};});}),null,2));
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
