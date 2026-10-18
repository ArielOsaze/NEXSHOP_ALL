const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
for(const w of [390,624]){
  const p=await b.newPage();await p.setViewport({width:w,height:1000});
  await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,3000));
  await p.evaluate(()=>{
    document.querySelector('[data-cookie-choice="all"]')?.click();
    const a=document.getElementById("sectionAuth"); if(a) a.hidden=true;
    const d=document.getElementById("sectionDashboard"); if(d){d.hidden=false; d.style.setProperty("display","grid","important");}
  });
  await new Promise(r=>setTimeout(r,1500));
  await p.screenshot({path:`C:/Users/ariel/Documents/NexShop 1.2/tmp/prod-dash-${w}.png`,fullPage:true});
  console.log(w,JSON.stringify(await p.evaluate(()=>{const g=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return[Math.round(r.x),Math.round(r.width),Math.round(r.y),Math.round(r.height)]};const c=getComputedStyle(document.querySelector(".tv-console-layout"));return{cols:c.gridTemplateColumns,main:g(".tv-console-main"),top:g(".tvd-top"),bal:g(".tvd-balance"),grid4:g(".tvd-grid4"),chart:g(".tvd-chart"),rail:g(".tvd-rail"),ov:document.documentElement.scrollWidth-innerWidth};})));
  await p.close();
}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
