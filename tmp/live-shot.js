const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
for(const [w,h,name] of [[1440,1000,"portal-live-1440"],[390,844,"portal-live-390"]]){
 const p=await b.newPage();await p.setViewport({width:w,height:h});
 const errs=[];p.on("pageerror",e=>errs.push(e.message));
 await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});
 await new Promise(r=>setTimeout(r,1500));
 const st=await p.evaluate(()=>({theme:document.documentElement.getAttribute("data-theme"),bg:getComputedStyle(document.body).backgroundColor,overflow:document.documentElement.scrollWidth-innerWidth,card:getComputedStyle(document.querySelector(".tv-auth-card")).backgroundColor,h1:(document.querySelector("#portalAuthHeadline")?.textContent||"").trim()}));
 console.log(name,JSON.stringify(st),errs.join("|").slice(0,120));
 await p.screenshot({path:`C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-2026/${name}.png`});await p.close();}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
