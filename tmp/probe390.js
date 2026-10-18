const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:390,height:844});await p.goto("http://localhost:8899/portal-reseller.html",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,500));
console.log(JSON.stringify(await p.evaluate(()=>{const L=document.querySelector(".tv-auth-layout"),C=document.querySelector(".tv-auth-card");const cl=getComputedStyle(L),cc=getComputedStyle(C);return{cols:cl.gridTemplateColumns,layoutW:cl.width,cardW:cc.width,cardMin:cc.minWidth,cardMax:cc.maxWidth,cardDisp:cc.display,cardPad:cc.padding,formW:getComputedStyle(document.querySelector(".tv-auth-card form")).width};}),null,2));
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
