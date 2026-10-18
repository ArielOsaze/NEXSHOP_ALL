const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{
const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:false,
 ignoreDefaultArgs:["--enable-automation"],
 args:["--disable-blink-features=AutomationControlled","--window-size=420,300"]});
const p=await b.newPage();
await p.setUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36");
await p.goto("https://nexshop.cloud/ts-check.html",{waitUntil:"networkidle2",timeout:60000});
for(let i=0;i<8;i++){await new Promise(r=>setTimeout(r,2500));const t=await p.title();const st=await p.evaluate(()=>({err:window.__err||null,tok:(window.__token||"").slice(0,20),ifr:document.querySelectorAll("iframe").length}));console.log(i,t,JSON.stringify(st));if(t.startsWith("OK")||t.startsWith("ERR"))break;}
await p.screenshot({path:"C:/Users/ariel/Documents/NexShop 1.2/tmp/ts-headed.png"});
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
