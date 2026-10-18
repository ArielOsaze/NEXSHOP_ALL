const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{window.__themeLog=[];const orig=Element.prototype.setAttribute;Element.prototype.setAttribute=function(n,v){if(this===document.documentElement&&n==="data-theme"){window.__themeLog.push({v,stack:(new Error().stack||"").split("\n").slice(1,5).join(" | ")});}return orig.call(this,n,v);};});
await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});
await new Promise(r=>setTimeout(r,1500));
console.log(JSON.stringify(await p.evaluate(()=>({theme:document.documentElement.getAttribute("data-theme"),cls:document.documentElement.className,log:window.__themeLog,path:location.pathname,store:localStorage.getItem("nexshop-public-theme"),cookie:document.cookie.slice(0,120)})),null,2));
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
