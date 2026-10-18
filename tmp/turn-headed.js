const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:false,args:["--window-size=420,900"]});const p=await b.newPage();
await p.setViewport({width:390,height:880});
await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});
await new Promise(r=>setTimeout(r,7000));
console.log(JSON.stringify(await p.evaluate(()=>{const c=document.getElementById("resellerLoginTurnstile");const st=document.getElementById("resellerLoginTurnstileStatus");return{w:c.getBoundingClientRect().width,h:c.getBoundingClientRect().height,iframes:c.querySelectorAll("iframe").length,html:c.innerHTML.slice(0,200),status:st.textContent.trim()};}),null,2));
await p.screenshot({path:"C:/Users/ariel/Documents/NexShop 1.2/tmp/turn-headed.png"});
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
