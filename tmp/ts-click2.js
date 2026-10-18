const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:false,ignoreDefaultArgs:["--enable-automation"],args:["--window-size=460,950"]});const p=await b.newPage();
await p.setViewport({width:430,height:900});
await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});
await new Promise(r=>setTimeout(r,2500));
await p.evaluate(()=>document.getElementById("resellerLoginTurnstile").scrollIntoView({block:"center"}));
await new Promise(r=>setTimeout(r,600));
const box=await p.evaluate(()=>{const w=document.getElementById("resellerLoginTurnstile");const r=w.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height,ifr:w.querySelectorAll("iframe").length};});
console.log("box",JSON.stringify(box));
await p.mouse.click(box.x+box.w/2, box.y+box.h/2);
for(let i=0;i<8;i++){await new Promise(r=>setTimeout(r,2500));const s=await p.evaluate(()=>{const inp=document.querySelector('input[name="cf-turnstile-response"]');const st=document.getElementById("resellerLoginTurnstileStatus");const w=document.getElementById("resellerLoginTurnstile");return{len:inp?(inp.value||"").length:0,status:st.textContent.trim().slice(0,60),ifr:w.querySelectorAll("iframe").length};});console.log(i,JSON.stringify(s));if(s.len>10)break;}
await p.screenshot({path:"C:/Users/ariel/Documents/NexShop 1.2/tmp/ts-success.png"});await b.close();})().catch(e=>{console.error(e);process.exit(1)});
