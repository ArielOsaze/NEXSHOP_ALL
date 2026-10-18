const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
for(const [view,w,h,name] of [["view-deposit",1440,1000,"deposit-1440"],["view-tiers",1440,1000,"tiers-1440"],["view-dashboard",1440,1000,"dash-1440"]]){
  const p=await b.newPage();
  await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel Budi",member_code:"M26001BQCNW46PT"}));});
  await p.setViewport({width:w,height:h});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,1500));
  await p.evaluate(()=>document.querySelector('[data-cookie-choice="all"]')?.click());
  await p.evaluate(v=>document.querySelector(`.tv-nav-link[data-view="${v}"]`)?.click(),view);
  await new Promise(r=>setTimeout(r,1200));
  await p.screenshot({path:`C:/Users/ariel/Documents/NexShop 1.2/tmp/${name}.png`});
  console.log(name,JSON.stringify(await p.evaluate(()=>{const q=s=>document.querySelector(s);const r=e=>e?[Math.round(e.getBoundingClientRect().width),getComputedStyle(e).backgroundColor,getComputedStyle(e).color]:null;return{head:!!q(".tvd-page-head"),ov:document.documentElement.scrollWidth-innerWidth,th:r(q(".tv-data-table thead th"))};})));
  await p.close();
}
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
