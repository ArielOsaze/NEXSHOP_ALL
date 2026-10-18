const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{
const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:false,
 ignoreDefaultArgs:["--enable-automation"],args:["--disable-blink-features=AutomationControlled","--window-size=420,320","--lang=en-US"]});
const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{
 Object.defineProperty(navigator,"webdriver",{get:()=>undefined});
 Object.defineProperty(navigator,"languages",{get:()=>["id-ID","id","en-US","en"]});
 Object.defineProperty(navigator,"plugins",{get:()=>[1,2,3,4,5]});
 window.chrome={runtime:{}};
});
await p.setUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36");
await p.goto("https://nexshop.cloud/ts-check.html",{waitUntil:"networkidle2",timeout:60000});
for(let i=0;i<10;i++){await new Promise(r=>setTimeout(r,3000));const t=await p.title();const s=await p.evaluate(()=>({tok:(window.__token||"").slice(0,16),err:window.__err||null,ifr:document.querySelectorAll("iframe").length}));console.log(i,t,JSON.stringify(s));if(t.startsWith("OK")||t.startsWith("ERR"))break;}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
