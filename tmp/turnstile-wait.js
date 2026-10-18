const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:390,height:900});
p.on("console",m=>{const t=m.text();if(/turnstile|error|blocked|csp|iframe/i.test(t))console.log("CONSOLE",m.type(),t.slice(0,160));});
await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});
for(const ms of [3000,9000,14000]){await new Promise(r=>setTimeout(r,ms===3000?3000:6000));
 const s=await p.evaluate(()=>{const c=document.getElementById("resellerLoginTurnstile");const st=document.getElementById("resellerLoginTurnstileStatus");return{cHidden:c.hidden,cDisp:getComputedStyle(c).display,cW:c.getBoundingClientRect().width,ifr:c.querySelectorAll("iframe").length,html:c.innerHTML.slice(0,120),status:st.textContent.trim(),stCls:st.className,stDisp:getComputedStyle(st).display};});
 console.log(ms,JSON.stringify(s));}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
