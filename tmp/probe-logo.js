const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
p.on("requestfailed",r=>console.log("FAILED",r.url(),r.failure()&&r.failure().errorText));
await p.setViewport({width:390,height:844});await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,4000));
console.log(JSON.stringify(await p.evaluate(()=>{const img=document.querySelector(".tv-auth-card-logo");const r=img.getBoundingClientRect();const c=getComputedStyle(img);return{src:img.currentSrc||img.src,complete:img.complete,nat:[img.naturalWidth,img.naturalHeight],rect:[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)],bg:c.backgroundColor,filter:c.filter,op:c.opacity,z:c.zIndex};}),null,2));
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
