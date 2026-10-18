const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
for(const [url,name] of [["https://nexshop.cloud/portal-reseller","portal"],["https://nexshop.cloud/admin/login","admin"]]){
 const p=await b.newPage();await p.setViewport({width:390,height:844});
 await p.goto(url,{waitUntil:"networkidle2",timeout:60000});await new Promise(r=>setTimeout(r,3000));
 await p.screenshot({path:`C:/Users/ariel/Documents/NexShop 1.2/tmp/prod-m-${name}.png`});
 console.log(name,JSON.stringify(await p.evaluate(()=>({ov:document.documentElement.scrollWidth-innerWidth,hero:!!document.querySelector(".nx-hero, .tv-auth-intro")&&getComputedStyle(document.querySelector(".nx-hero, .tv-auth-intro")).display}))));
 await p.close();}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
