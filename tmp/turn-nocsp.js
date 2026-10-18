const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const https=require("https");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:390,height:900});
await p.setRequestInterception(true);
p.on("request",async req=>{
  if(req.isNavigationRequest()&&req.url().includes("/portal-reseller")){
    https.get(req.url(),{headers:{"user-agent":await b.userAgent()}},res=>{
      let body="";res.on("data",d=>body+=d);res.on("end",()=>{
        const h={...res.headers};delete h["content-security-policy"];delete h["content-encoding"];delete h["content-length"];
        req.respond({status:res.statusCode,headers:h,body});});
    }).on("error",()=>req.continue());
    return;
  }
  req.continue();
});
await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});
await new Promise(r=>setTimeout(r,9000));
console.log(JSON.stringify(await p.evaluate(()=>{const c=document.getElementById("resellerLoginTurnstile");const s=document.getElementById("resellerLoginTurnstileStatus");return{iframes:c.querySelectorAll("iframe").length,w:c.getBoundingClientRect().width,status:s.textContent.trim(),html:c.innerHTML.slice(0,160)};}),null,2));
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
