const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:390,height:900});
await p.evaluateOnNewDocument(()=>{window.__viol=[];document.addEventListener("securitypolicyviolation",e=>{window.__viol.push({d:e.violatedDirective,b:e.blockedURI.slice(0,80)});});});
await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});
await new Promise(r=>setTimeout(r,6000));
console.log(JSON.stringify(await p.evaluate(()=>window.__viol.slice(0,10)),null,2));
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
