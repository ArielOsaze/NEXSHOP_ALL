const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:390,height:900});await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});await new Promise(r=>setTimeout(r,1200));
console.log(JSON.stringify(await p.evaluate(()=>{const bn=document.querySelector(".nexshop-cookie-banner");if(!bn)return null;return{html:bn.innerHTML.slice(0,300),btns:[...bn.querySelectorAll("button")].map(x=>({cls:x.className,txt:x.textContent.trim(),bg:getComputedStyle(x).backgroundColor,c:getComputedStyle(x).color}))};}),null,2));
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
