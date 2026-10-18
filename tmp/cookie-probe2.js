const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:390,height:900});await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});await new Promise(r=>setTimeout(r,1200));
console.log(JSON.stringify(await p.evaluate(()=>{const el=document.querySelector(".nexshop-cookie-button--primary");const hits=[];
for(const sh of document.styleSheets){let rs;try{rs=sh.cssRules}catch(e){continue}for(const r of rs){if(!r.selectorText||!r.style)continue;let m=false;try{m=el.matches(r.selectorText)}catch(e){continue}if(m&&(r.style.backgroundColor||r.style.background))hits.push({f:(sh.href||"inline").split("/").pop().slice(0,40),sel:r.selectorText,bg:r.style.backgroundColor||r.style.background,imp:r.style.getPropertyPriority("background-color")||r.style.getPropertyPriority("background")});}}
const order=[...document.querySelectorAll("link[rel=stylesheet]")].map(l=>(l.getAttribute("href")||"").split("/").pop());
return{hits,order:order.slice(-6)};}),null,2));
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
