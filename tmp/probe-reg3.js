const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
for(const [w,h,name] of [[1440,1000,"reg-1440"],[390,844,"reg-390"]]){
 const p=await b.newPage();const errs=[];p.on("pageerror",e=>errs.push(e.message));
 await p.setViewport({width:w,height:h});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,1000));
 await p.evaluate(()=>{document.querySelector('[data-cookie-choice="all"]')?.click();document.getElementById("tabBtnRegister")?.click();});
 await new Promise(r=>setTimeout(r,1200));
 await p.screenshot({path:`C:/Users/ariel/Documents/NexShop 1.2/tmp/${name}.png`});
 console.log(name,JSON.stringify(await p.evaluate(()=>{const st=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return[Math.round(r.width),Math.round(r.height),getComputedStyle(e).display]};return{pane:st("#authPaneRegister"),email:st("#regEmail"),wa:st("#regWhatsapp"),ov:document.documentElement.scrollWidth-innerWidth,err:null};})),errs.slice(0,2).join("|"));
 await p.close();
}
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
